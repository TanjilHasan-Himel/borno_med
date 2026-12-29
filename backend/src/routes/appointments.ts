import { Router } from 'express';
import { z } from 'zod';
import { query, withTx } from '../db/pool';
import { queueNotification, writeAudit } from '../lib/audit';
import { todayDhakaIso } from '../lib/date';
import { assertBranchAccess, requireAuth, requireRole } from '../middleware/auth';
import { AppError, asyncHandler } from '../middleware/errors';
import { emitPatientEvent, emitQueueUpdate } from '../realtime/sse';

export const appointmentsRouter = Router();

const createApptSchema = z.object({
  slotId: z.string().uuid(),
  patientId: z.string().uuid().optional(),
  reason: z.string().trim().max(300).optional(),
  visitType: z.enum(['NEW', 'FOLLOW_UP']).optional(),
});

const vitalsSchema = z.object({
  bpReading: z.string().trim().max(16).optional(),
  pulseBpm: z.coerce.number().int().min(25).max(260).optional(),
  weightKg: z.coerce.number().min(0.5).max(400).optional(),
  tempF: z.coerce.number().min(90).max(112).optional(),
});

const statusUpdateSchema = z.object({
  status: z.enum(['WAITING', 'IN_CONSULT', 'COMPLETED', 'SKIPPED', 'CANCELLED']).optional(),
  notes: z.string().trim().max(500).optional(),
  rxAdvice: z.string().trim().max(1500).optional(),
  reason: z.string().trim().max(300).optional(),
  expectedVersion: z.number().int().positive().optional(),
});

const emergencyShiftSchema = z.object({
  mode: z.enum(['DELAY', 'CANCEL']),
  delayMinutes: z.number().int().min(15).max(240).optional(),
  slotDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  reason: z.string().trim().min(5).max(300),
});

interface LockedSlotRow {
  id: string;
  doctor_id: string;
  branch_id: string;
  slot_date: string;
  start_time: string;
  serial_no: number;
  status: string;
  consultation_fee_bdt: number;
  doctor_name: string;
  room_no: string;
}

appointmentsRouter.post(
  '/appointments',
  requireAuth,
  requireRole('PATIENT', 'RECEPTIONIST', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const body = createApptSchema.parse(req.body);
    const user = req.user!;

    const patientId = user.role === 'PATIENT' ? user.patientId : body.patientId;
    if (!patientId) {
      throw new AppError(400, 'PATIENT_REQUIRED', 'patientId is required for staff bookings');
    }

    const result = await withTx(async (client) => {
      const pRes = await client.query<{ id: string; full_name: string; mrn: string }>(
        'SELECT id, full_name, mrn FROM patients WHERE id = $1',
        [patientId]
      );
      if (!pRes.rows[0]) {
        throw new AppError(404, 'PATIENT_NOT_FOUND', 'Patient not found');
      }

      // Row-level lock guarantees sequential evaluation even under parallel requests.
      const slotRes = await client.query<LockedSlotRow>(
        `SELECT s.id, s.doctor_id, s.branch_id, s.slot_date::text AS slot_date,
                s.start_time::text AS start_time, s.serial_no, s.status,
                d.consultation_fee_bdt, u.full_name AS doctor_name, d.room_no
           FROM appointment_slots s
           JOIN doctors d ON d.id = s.doctor_id
           JOIN users u ON u.id = d.user_id
          WHERE s.id = $1
          FOR UPDATE OF s`,
        [body.slotId]
      );
      const slot = slotRes.rows[0];
      if (!slot) {
        throw new AppError(404, 'SLOT_NOT_FOUND', 'Appointment slot not found');
      }

      if (user.role === 'RECEPTIONIST') {
        assertBranchAccess(user, slot.branch_id);
      }

      if (slot.status !== 'OPEN') {
        throw new AppError(
          409,
          'SLOT_UNAVAILABLE',
          'This slot is no longer available. Please refresh and choose another slot.'
        );
      }

      await client.query(
        `UPDATE appointment_slots
            SET status = 'BOOKED', version = version + 1
          WHERE id = $1`,
        [slot.id]
      );

      // Auto-detect FOLLOW_UP if patient visited the same doctor in the last 30 days.
      let visitType: 'NEW' | 'FOLLOW_UP' = body.visitType ?? 'NEW';
      if (!body.visitType) {
        const priorRes = await client.query(
          `SELECT id FROM appointments
            WHERE patient_id = $1 AND doctor_id = $2 AND status = 'COMPLETED'
              AND completed_at >= NOW() - INTERVAL '30 days'
            LIMIT 1`,
          [patientId, slot.doctor_id]
        );
        if (priorRes.rowCount && priorRes.rowCount > 0) visitType = 'FOLLOW_UP';
      }

      // Unique partial index ux_appointments_active_slot adds a second physical safety net.
      const apptRes = await client.query(
        `INSERT INTO appointments
           (slot_id, patient_id, doctor_id, branch_id, serial_no, status, reason, visit_type)
         VALUES ($1, $2, $3, $4, $5, 'BOOKED', $6, $7::visit_type_enum)
         RETURNING id, slot_id, patient_id, doctor_id, branch_id, serial_no, status, reason, visit_type, version, created_at`,
        [slot.id, patientId, slot.doctor_id, slot.branch_id, slot.serial_no, body.reason ?? null, visitType]
      );
      const appointment = apptRes.rows[0];

      const invRes = await client.query(
        `INSERT INTO invoices
           (patient_id, branch_id, appointment_id, description, subtotal_bdt, status)
         VALUES ($1, $2, $3, $4, $5, 'UNPAID')
         RETURNING id, invoice_no, subtotal_bdt, discount_bdt, status`,
        [
          patientId,
          slot.branch_id,
          appointment.id,
          `Consultation: ${slot.doctor_name} (${slot.slot_date})`,
          slot.consultation_fee_bdt,
        ]
      );

      await queueNotification(client, {
        patientId,
        eventType: 'BOOKING_CONFIRMED',
        title: `Appointment confirmed (#${slot.serial_no})`,
        body: `Booked with ${slot.doctor_name} (Room ${slot.room_no}) on ${slot.slot_date} at ${slot.start_time.slice(0, 5)}. Serial #${slot.serial_no}.`,
      });

      await writeAudit(client, {
        actor: user,
        branchId: slot.branch_id,
        entityType: 'appointment',
        entityId: appointment.id,
        action: 'APPOINTMENT_BOOKED',
        after: {
          slotId: slot.id,
          patientId,
          mrn: pRes.rows[0].mrn,
          serialNo: slot.serial_no,
          invoiceNo: invRes.rows[0].invoice_no,
        },
      });

      return { appointment, invoice: invRes.rows[0], branchId: slot.branch_id };
    });

    emitQueueUpdate(result.branchId);
    emitPatientEvent(patientId, 'appointment', {
      type: 'BOOKED',
      appointmentId: result.appointment.id,
      serialNo: result.appointment.serial_no,
    });

    res.status(201).json({
      appointment: result.appointment,
      invoice: result.invoice,
    });
  })
);

appointmentsRouter.get(
  '/appointments',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const date =
      typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
        ? req.query.date
        : null;
    const doctorId = typeof req.query.doctorId === 'string' && req.query.doctorId ? req.query.doctorId : null;
    const branchId = typeof req.query.branchId === 'string' && req.query.branchId ? req.query.branchId : null;

    const params: unknown[] = [];
    const conditions: string[] = [];

    if (user.role === 'PATIENT') {
      params.push(user.patientId);
      conditions.push(`a.patient_id = $${params.length}`);
    } else if (user.role === 'DOCTOR') {
      params.push(user.doctorId);
      conditions.push(`a.doctor_id = $${params.length}`);
    } else if (user.role !== 'ADMIN' && user.branchId) {
      params.push(user.branchId);
      conditions.push(`a.branch_id = $${params.length}`);
    }

    if (date) {
      params.push(date);
      conditions.push(`s.slot_date = $${params.length}::date`);
    }
    if (doctorId && user.role !== 'DOCTOR') {
      params.push(doctorId);
      conditions.push(`a.doctor_id = $${params.length}`);
    }
    if (branchId && (user.role === 'ADMIN' || user.role === 'PATIENT')) {
      params.push(branchId);
      conditions.push(`a.branch_id = $${params.length}`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await query(
      `SELECT a.id, a.slot_id, a.patient_id, a.doctor_id, a.branch_id,
              a.serial_no, a.status, a.reason, a.notes, a.rx_advice, a.visit_type, a.version,
              a.bp_reading, a.pulse_bpm, a.weight_kg, a.temp_f,
              a.checked_in_at, a.started_at, a.completed_at, a.created_at,
              s.slot_date::text AS slot_date, s.start_time::text AS start_time, s.delay_minutes,
              p.full_name AS patient_name, p.mrn AS patient_mrn, p.phone AS patient_phone,
              p.age_years AS patient_age, p.gender AS patient_gender, p.blood_group AS patient_blood_group,
              p.allergies AS patient_allergies,
              u.full_name AS doctor_name, d.specialty, d.room_no, d.avg_consult_min,
              d.emergency_message, b.name AS branch_name, b.code AS branch_code, b.address AS branch_address, b.phone AS branch_phone,
              i.id AS invoice_id, i.invoice_no, i.status AS invoice_status,
              (SELECT COUNT(*)::int
                 FROM appointments a2
                 JOIN appointment_slots s2 ON s2.id = a2.slot_id
                WHERE a2.doctor_id = a.doctor_id
                  AND s2.slot_date = s.slot_date
                  AND a2.status IN ('BOOKED', 'WAITING', 'DELAYED', 'IN_CONSULT')
                  AND a2.serial_no < a.serial_no) AS patients_ahead,
              (SELECT a3.serial_no
                 FROM appointments a3
                 JOIN appointment_slots s3 ON s3.id = a3.slot_id
                WHERE a3.doctor_id = a.doctor_id
                  AND s3.slot_date = s.slot_date
                  AND a3.status = 'IN_CONSULT'
                LIMIT 1) AS now_serving_serial
         FROM appointments a
         JOIN appointment_slots s ON s.id = a.slot_id
         JOIN patients p ON p.id = a.patient_id
         JOIN doctors d ON d.id = a.doctor_id
         JOIN users u ON u.id = d.user_id
         JOIN branches b ON b.id = a.branch_id
         LEFT JOIN invoices i ON i.appointment_id = a.id
        ${where}
        ORDER BY s.slot_date DESC, a.serial_no ASC
        LIMIT 100`,
      params
    );

    const mapped = rows.map((row) => ({
      ...row,
      eta_min:
        ['BOOKED', 'WAITING', 'DELAYED'].includes(row.status)
          ? Number(row.patients_ahead) * Number(row.avg_consult_min) + Number(row.delay_minutes || 0)
          : 0,
    }));

    res.json({ appointments: mapped });
  })
);

const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  BOOKED: ['WAITING', 'IN_CONSULT', 'SKIPPED', 'CANCELLED'],
  DELAYED: ['WAITING', 'IN_CONSULT', 'SKIPPED', 'CANCELLED'],
  WAITING: ['IN_CONSULT', 'SKIPPED', 'CANCELLED'],
  IN_CONSULT: ['COMPLETED', 'SKIPPED'],
  SKIPPED: ['WAITING', 'IN_CONSULT', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
};

appointmentsRouter.patch(
  '/appointments/:id/vitals',
  requireAuth,
  requireRole('RECEPTIONIST', 'DOCTOR', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const apptId = req.params.id;
    const body = vitalsSchema.parse(req.body);
    const user = req.user!;

    const updated = await withTx(async (client) => {
      const existingRes = await client.query(`SELECT * FROM appointments WHERE id = $1 FOR UPDATE`, [apptId]);
      const current = existingRes.rows[0];
      if (!current) throw new AppError(404, 'NOT_FOUND', 'Appointment not found');
      if (user.role === 'DOCTOR' && current.doctor_id !== user.doctorId) {
        throw new AppError(403, 'FORBIDDEN', 'You can only update vitals for your own queue');
      }
      if (user.role === 'RECEPTIONIST') assertBranchAccess(user, current.branch_id);

      const apptRes = await client.query(
        `UPDATE appointments
            SET bp_reading = COALESCE($1, bp_reading),
                pulse_bpm = COALESCE($2, pulse_bpm),
                weight_kg = COALESCE($3, weight_kg),
                temp_f = COALESCE($4, temp_f),
                updated_at = NOW()
          WHERE id = $5
          RETURNING *`,
        [body.bpReading ?? null, body.pulseBpm ?? null, body.weightKg ?? null, body.tempF ?? null, apptId]
      );

      await client.query(
        `UPDATE patients
            SET last_bp = COALESCE($1, last_bp),
                last_pulse_bpm = COALESCE($2, last_pulse_bpm),
                last_weight_kg = COALESCE($3, last_weight_kg)
          WHERE id = $4`,
        [body.bpReading ?? null, body.pulseBpm ?? null, body.weightKg ?? null, current.patient_id]
      );

      await writeAudit(client, {
        actor: user,
        branchId: current.branch_id,
        entityType: 'appointment',
        entityId: apptId,
        action: 'VITALS_RECORDED',
        after: body,
      });

      return apptRes.rows[0];
    });

    res.json({ appointment: updated });
  })
);

appointmentsRouter.patch(
  '/appointments/:id/status',
  requireAuth,
  requireRole('DOCTOR', 'RECEPTIONIST', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const apptId = req.params.id;
    const body = statusUpdateSchema.parse(req.body);
    const user = req.user!;

    const result = await withTx(async (client) => {
      const existingRes = await client.query(
        `SELECT a.*, s.slot_date::text AS slot_date, u.full_name AS doctor_name
           FROM appointments a
           JOIN appointment_slots s ON s.id = a.slot_id
           JOIN doctors d ON d.id = a.doctor_id
           JOIN users u ON u.id = d.user_id
          WHERE a.id = $1
          FOR UPDATE OF a`,
        [apptId]
      );
      const current = existingRes.rows[0];
      if (!current) {
        throw new AppError(404, 'NOT_FOUND', 'Appointment not found');
      }

      if (user.role === 'DOCTOR' && current.doctor_id !== user.doctorId) {
        throw new AppError(403, 'FORBIDDEN', 'You can only manage your own queue');
      }
      if (user.role === 'RECEPTIONIST') {
        assertBranchAccess(user, current.branch_id);
      }

      if (body.expectedVersion !== undefined && current.version !== body.expectedVersion) {
        throw new AppError(
          409,
          'VERSION_CONFLICT',
          'Appointment was updated by someone else. Refresh before retrying.',
          { current }
        );
      }

      const nextStatus = body.status ?? current.status;
      if (body.status && body.status !== current.status) {
        const allowed = ALLOWED_TRANSITIONS[current.status] ?? [];
        if (!allowed.includes(body.status)) {
          throw new AppError(
            400,
            'INVALID_TRANSITION',
            `Cannot move appointment from ${current.status} to ${body.status}`
          );
        }
      }

      if (nextStatus === 'IN_CONSULT' && current.status !== 'IN_CONSULT') {
        const busy = await client.query(
          `SELECT a.id, a.serial_no
             FROM appointments a
             JOIN appointment_slots s ON s.id = a.slot_id
            WHERE a.doctor_id = $1
              AND s.slot_date = $2::date
              AND a.status = 'IN_CONSULT'
              AND a.id <> $3`,
          [current.doctor_id, current.slot_date, apptId]
        );
        if (busy.rows[0]) {
          throw new AppError(
            409,
            'DOCTOR_BUSY',
            `Serial #${busy.rows[0].serial_no} is currently in consultation. Complete or skip it first.`
          );
        }
      }

      const checkedInAt = nextStatus === 'WAITING' && !current.checked_in_at ? new Date() : current.checked_in_at;
      const startedAt = nextStatus === 'IN_CONSULT' && !current.started_at ? new Date() : current.started_at;
      const completedAt = nextStatus === 'COMPLETED' && !current.completed_at ? new Date() : current.completed_at;

      const updatedRes = await client.query(
        `UPDATE appointments
            SET status = $1,
                notes = COALESCE($2, notes),
                rx_advice = COALESCE($3, rx_advice),
                checked_in_at = $4,
                started_at = $5,
                completed_at = $6,
                version = version + 1,
                updated_at = NOW()
          WHERE id = $7
          RETURNING *`,
        [nextStatus, body.notes ?? null, body.rxAdvice ?? null, checkedInAt, startedAt, completedAt, apptId]
      );
      const updated = updatedRes.rows[0];

      if (nextStatus === 'CANCELLED' && current.status !== 'CANCELLED') {
        await client.query(
          `UPDATE appointment_slots SET status = 'OPEN', version = version + 1 WHERE id = $1`,
          [current.slot_id]
        );
      }

      if (nextStatus === 'COMPLETED' && current.status !== 'COMPLETED' && current.started_at) {
        const actualMin = Math.max(
          5,
          Math.min(60, Math.round((Date.now() - new Date(current.started_at).getTime()) / 60_000))
        );
        await client.query(
          `UPDATE doctors
              SET avg_consult_min = GREATEST(5, LEAST(60, ROUND((avg_consult_min * 3 + $1) / 4.0)::int))
            WHERE id = $2`,
          [actualMin, current.doctor_id]
        );
      }

      if (body.status && body.status !== current.status && ['IN_CONSULT', 'SKIPPED', 'CANCELLED'].includes(body.status)) {
        const messages: Record<string, string> = {
          IN_CONSULT: `Serial #${current.serial_no} is now being called by ${current.doctor_name}. Please enter the room.`,
          SKIPPED: `Serial #${current.serial_no} was marked skipped. Visit reception to re-enter the queue.`,
          CANCELLED: `Your appointment (#${current.serial_no}) with ${current.doctor_name} was cancelled.${body.reason ? ` Reason: ${body.reason}` : ''}`,
        };
        await queueNotification(client, {
          patientId: current.patient_id,
          eventType: `APPOINTMENT_${body.status}`,
          title: `Serial #${current.serial_no}: ${body.status.replace('_', ' ')}`,
          body: messages[body.status],
        });
      }

      await writeAudit(client, {
        actor: user,
        branchId: current.branch_id,
        entityType: 'appointment',
        entityId: apptId,
        action: body.status ? `APPOINTMENT_${body.status}` : 'APPOINTMENT_RX_UPDATED',
        reason: body.reason ?? null,
        before: { status: current.status, version: current.version },
        after: { status: updated.status, rxAdvice: updated.rx_advice, version: updated.version },
      });

      return updated;
    });

    emitQueueUpdate(result.branch_id);
    emitPatientEvent(result.patient_id, 'appointment', {
      type: result.status,
      appointmentId: result.id,
      serialNo: result.serial_no,
    });

    res.json({ appointment: result });
  })
);

appointmentsRouter.post(
  '/doctors/:id/emergency-shift',
  requireAuth,
  requireRole('DOCTOR', 'RECEPTIONIST', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const doctorId = req.params.id;
    const body = emergencyShiftSchema.parse(req.body);
    const user = req.user!;
    const targetDate = body.slotDate ?? todayDhakaIso();

    if (body.mode === 'DELAY' && !body.delayMinutes) {
      throw new AppError(400, 'DELAY_REQUIRED', 'delayMinutes is required when mode is DELAY');
    }

    const result = await withTx(async (client) => {
      const docRes = await client.query<{
        id: string;
        branch_id: string;
        full_name: string;
      }>(
        `SELECT d.id, d.branch_id, u.full_name
           FROM doctors d
           JOIN users u ON u.id = d.user_id
          WHERE d.id = $1
          FOR UPDATE OF d`,
        [doctorId]
      );
      const doc = docRes.rows[0];
      if (!doc) {
        throw new AppError(404, 'DOCTOR_NOT_FOUND', 'Doctor not found');
      }
      if (user.role === 'DOCTOR' && user.doctorId !== doctorId) {
        throw new AppError(403, 'FORBIDDEN', 'You can only update your own schedule');
      }
      if (user.role === 'RECEPTIONIST') {
        assertBranchAccess(user, doc.branch_id);
      }

      const emergencyMsg =
        body.mode === 'DELAY'
          ? `Delayed by ${body.delayMinutes} min: ${body.reason}`
          : `Unavailable today (${targetDate}): ${body.reason}`;

      await client.query(`UPDATE doctors SET emergency_message = $1 WHERE id = $2`, [
        emergencyMsg,
        doctorId,
      ]);

      const affectedAppts = await client.query<{
        id: string;
        slot_id: string;
        patient_id: string;
        serial_no: number;
        status: string;
      }>(
        `SELECT a.id, a.slot_id, a.patient_id, a.serial_no, a.status
           FROM appointments a
           JOIN appointment_slots s ON s.id = a.slot_id
          WHERE a.doctor_id = $1
            AND s.slot_date = $2::date
            AND a.status IN ('BOOKED', 'WAITING', 'DELAYED')
          FOR UPDATE OF a`,
        [doctorId, targetDate]
      );

      if (body.mode === 'DELAY') {
        await client.query(
          `UPDATE appointment_slots
              SET delay_minutes = delay_minutes + $1,
                  status = CASE WHEN status = 'OPEN' THEN 'DELAYED'::slot_status ELSE status END,
                  version = version + 1
            WHERE doctor_id = $2
              AND slot_date = $3::date
              AND status IN ('OPEN', 'BOOKED', 'DELAYED')`,
          [body.delayMinutes, doctorId, targetDate]
        );

        await client.query(
          `UPDATE appointments a
              SET status = CASE WHEN a.status = 'BOOKED' THEN 'DELAYED'::appointment_status ELSE a.status END,
                  version = a.version + 1,
                  updated_at = NOW()
            FROM appointment_slots s
           WHERE a.slot_id = s.id
             AND a.doctor_id = $1
             AND s.slot_date = $2::date
             AND a.status IN ('BOOKED', 'WAITING', 'DELAYED')`,
          [doctorId, targetDate]
        );
      } else {
        await client.query(
          `UPDATE appointment_slots
              SET status = 'CANCELLED', version = version + 1
            WHERE doctor_id = $1
              AND slot_date = $2::date
              AND status IN ('OPEN', 'BOOKED', 'DELAYED')`,
          [doctorId, targetDate]
        );

        await client.query(
          `UPDATE appointments a
              SET status = 'CANCELLED',
                  version = a.version + 1,
                  updated_at = NOW()
            FROM appointment_slots s
           WHERE a.slot_id = s.id
             AND a.doctor_id = $1
             AND s.slot_date = $2::date
             AND a.status IN ('BOOKED', 'WAITING', 'DELAYED')`,
          [doctorId, targetDate]
        );
      }

      for (const appt of affectedAppts.rows) {
        await queueNotification(client, {
          patientId: appt.patient_id,
          eventType: body.mode === 'DELAY' ? 'SCHEDULE_DELAY' : 'SCHEDULE_CANCELLED',
          title:
            body.mode === 'DELAY'
              ? `${doc.full_name} delayed (+${body.delayMinutes}m)`
              : `${doc.full_name} unavailable today`,
          body:
            body.mode === 'DELAY'
              ? `Serial #${appt.serial_no} on ${targetDate} is delayed by ${body.delayMinutes} minutes. Reason: ${body.reason}.`
              : `Serial #${appt.serial_no} on ${targetDate} has been cancelled due to an emergency. Reason: ${body.reason}. Please reschedule at your convenience.`,
          channels: ['IN_APP', 'SMS_SIM'],
        });
      }

      await writeAudit(client, {
        actor: user,
        branchId: doc.branch_id,
        entityType: 'doctor_schedule',
        entityId: doctorId,
        action: body.mode === 'DELAY' ? 'EMERGENCY_DELAY' : 'EMERGENCY_CANCEL',
        reason: body.reason,
        after: {
          mode: body.mode,
          delayMinutes: body.delayMinutes ?? null,
          slotDate: targetDate,
          affectedPatients: affectedAppts.rowCount,
        },
      });

      return {
        branchId: doc.branch_id,
        emergencyMessage: emergencyMsg,
        affectedAppointments: affectedAppts.rows,
      };
    });

    emitQueueUpdate(result.branchId);
    for (const appt of result.affectedAppointments) {
      emitPatientEvent(appt.patient_id, 'schedule_change', {
        mode: body.mode,
        serialNo: appt.serial_no,
        message: result.emergencyMessage,
      });
    }

    res.json({
      ok: true,
      mode: body.mode,
      affectedCount: result.affectedAppointments.length,
      emergencyMessage: result.emergencyMessage,
    });
  })
);
