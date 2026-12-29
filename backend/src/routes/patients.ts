import { Router } from 'express';
import { z } from 'zod';
import { query, withTx } from '../db/pool';
import { writeAudit } from '../lib/audit';
import {
  assertCanAccessPatient,
  normalizeBdPhone,
  requireAuth,
  requireRole,
} from '../middleware/auth';
import { AppError, asyncHandler } from '../middleware/errors';

export const patientsRouter = Router();

const createPatientSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(10).max(20),
  ageYears: z.coerce.number().int().min(0).max(130).optional(),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']).optional(),
  bloodGroup: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']).optional(),
  allergies: z.string().trim().max(250).optional(),
  lastBp: z.string().trim().max(16).optional(),
  lastPulseBpm: z.coerce.number().int().min(25).max(260).optional(),
  lastWeightKg: z.coerce.number().min(0.5).max(400).optional(),
  homeBranchId: z.string().uuid().optional(),
});

patientsRouter.get(
  '/',
  requireAuth,
  requireRole('RECEPTIONIST', 'DOCTOR', 'LAB_TECH', 'PATHOLOGIST', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const raw = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const limit = Math.min(Math.max(Number(req.query.limit) || 25, 1), 50);
    const digits = normalizeBdPhone(raw);

    if (!raw) {
      const { rows } = await query(
        `SELECT p.id, p.mrn, p.full_name, p.phone, p.age_years, p.gender, p.blood_group,
                p.last_bp, p.last_pulse_bpm, p.last_weight_kg, p.allergies,
                p.home_branch_id, b.name AS home_branch_name, p.created_at
           FROM patients p
           LEFT JOIN branches b ON b.id = p.home_branch_id
          ORDER BY p.created_at DESC
          LIMIT $1`,
        [limit]
      );
      res.json({ patients: rows });
      return;
    }

    const pattern = `%${raw.toLowerCase()}%`;
    const phonePattern = digits.length >= 4 ? `%${digits}%` : pattern;
    const { rows } = await query(
      `SELECT p.id, p.mrn, p.full_name, p.phone, p.age_years, p.gender, p.blood_group,
              p.last_bp, p.last_pulse_bpm, p.last_weight_kg, p.allergies,
              p.home_branch_id, b.name AS home_branch_name, p.created_at
         FROM patients p
         LEFT JOIN branches b ON b.id = p.home_branch_id
        WHERE LOWER(p.mrn) LIKE $1
           OR p.phone LIKE $2
           OR LOWER(p.full_name) LIKE $1
        ORDER BY p.created_at DESC
        LIMIT $3`,
      [pattern, phonePattern, limit]
    );
    res.json({ patients: rows });
  })
);

patientsRouter.post(
  '/',
  requireAuth,
  requireRole('RECEPTIONIST', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const body = createPatientSchema.parse(req.body);
    const phone = normalizeBdPhone(body.phone);
    if (phone.length < 10 || phone.length > 15) {
      throw new AppError(400, 'INVALID_PHONE', 'Enter a valid phone number');
    }

    const patient = await withTx(async (client) => {
      const dup = await client.query(
        `SELECT id, mrn, full_name, phone, home_branch_id FROM patients WHERE phone = $1`,
        [phone]
      );
      if (dup.rows[0]) {
        throw new AppError(
          409,
          'PATIENT_EXISTS',
          'Patient already registered with this phone across branches.',
          { existing: dup.rows[0] }
        );
      }

      const branchId = body.homeBranchId ?? req.user!.branchId ?? null;
      const { rows } = await client.query(
        `INSERT INTO patients (full_name, phone, age_years, date_of_birth, gender, blood_group, allergies, last_bp, last_pulse_bpm, last_weight_kg, home_branch_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING id, mrn, full_name, phone, age_years, date_of_birth, gender, blood_group, allergies, last_bp, last_pulse_bpm, last_weight_kg, home_branch_id, created_at`,
        [
          body.fullName,
          phone,
          body.ageYears ?? null,
          body.dateOfBirth ?? null,
          body.gender ?? null,
          body.bloodGroup ?? null,
          body.allergies ?? null,
          body.lastBp ?? null,
          body.lastPulseBpm ?? null,
          body.lastWeightKg ?? null,
          branchId,
        ]
      );

      await writeAudit(client, {
        actor: req.user!,
        branchId,
        entityType: 'patient',
        entityId: rows[0].id,
        action: 'PATIENT_CREATED',
        after: { mrn: rows[0].mrn, fullName: body.fullName, phone },
      });

      return rows[0];
    });

    res.status(201).json({ patient });
  })
);

patientsRouter.get(
  '/:id/summary',
  requireAuth,
  asyncHandler(async (req, res) => {
    const patientId = req.params.id;
    assertCanAccessPatient(req.user!, patientId);

    const { rows: pRows } = await query(
      `SELECT p.id, p.mrn, p.full_name, p.phone, p.age_years, p.date_of_birth, p.gender,
              p.blood_group, p.last_bp, p.last_pulse_bpm, p.last_weight_kg, p.allergies,
              p.home_branch_id, b.name AS home_branch_name, p.created_at
         FROM patients p
         LEFT JOIN branches b ON b.id = p.home_branch_id
        WHERE p.id = $1`,
      [patientId]
    );
    if (!pRows[0]) {
      throw new AppError(404, 'NOT_FOUND', 'Patient not found');
    }

    const { rows: appointments } = await query(
      `SELECT a.id, a.serial_no, a.status, a.reason, a.created_at,
              s.slot_date::text AS slot_date, s.start_time::text AS start_time, s.delay_minutes,
              u.full_name AS doctor_name, d.specialty, d.room_no, b.name AS branch_name
         FROM appointments a
         JOIN appointment_slots s ON s.id = a.slot_id
         JOIN doctors d ON d.id = a.doctor_id
         JOIN users u ON u.id = d.user_id
         JOIN branches b ON b.id = a.branch_id
        WHERE a.patient_id = $1
        ORDER BY s.slot_date DESC, s.start_time DESC
        LIMIT 30`,
      [patientId]
    );

    const isPatient = req.user!.role === 'PATIENT';
    const { rows: labOrders } = await query(
      `SELECT lo.id, lo.order_no, lo.status, lo.sample_code,
              CASE WHEN $2 AND lo.status <> 'APPROVED' THEN NULL ELSE lo.result_value END AS result_value,
              CASE WHEN $2 AND lo.status <> 'APPROVED' THEN NULL ELSE lo.result_summary END AS result_summary,
              lo.approved_at, lo.created_at,
              lt.code AS test_code, lt.name AS test_name, lt.unit, lt.reference_range,
              b.name AS branch_name
         FROM lab_orders lo
         JOIN lab_tests lt ON lt.id = lo.test_id
         JOIN branches b ON b.id = lo.branch_id
        WHERE lo.patient_id = $1
        ORDER BY lo.created_at DESC
        LIMIT 30`,
      [patientId, isPatient]
    );

    const { rows: invoices } = await query(
      `SELECT i.id, i.invoice_no, i.description, i.subtotal_bdt, i.discount_bdt,
              i.status, i.created_at, b.name AS branch_name,
              COALESCE(SUM(CASE WHEN pt.type = 'PAYMENT' THEN pt.amount_bdt ELSE 0 END), 0)::int AS paid_bdt,
              COALESCE(SUM(CASE WHEN pt.type = 'REFUND' THEN pt.amount_bdt ELSE 0 END), 0)::int AS refunded_bdt
         FROM invoices i
         JOIN branches b ON b.id = i.branch_id
         LEFT JOIN payment_transactions pt ON pt.invoice_id = i.id
        WHERE i.patient_id = $1
        GROUP BY i.id, b.name
        ORDER BY i.created_at DESC
        LIMIT 30`,
      [patientId]
    );

    const mappedInvoices = invoices.map((inv) => {
      const netTotal = inv.subtotal_bdt - inv.discount_bdt;
      const netPaid = inv.paid_bdt - inv.refunded_bdt;
      return {
        ...inv,
        net_total_bdt: netTotal,
        net_paid_bdt: netPaid,
        due_bdt: Math.max(0, netTotal - netPaid),
      };
    });

    res.json({
      patient: pRows[0],
      appointments,
      labOrders,
      invoices: mappedInvoices,
    });
  })
);
