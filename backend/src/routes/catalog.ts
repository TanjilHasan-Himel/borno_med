import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { query, withTx } from '../db/pool';
import { writeAudit } from '../lib/audit';
import { addDaysDhakaIso, todayDhakaIso } from '../lib/date';
import { getPublicQueueSnapshot } from '../lib/queue';
import { requireAuth, requireRole } from '../middleware/auth';
import { AppError, asyncHandler } from '../middleware/errors';
import { handlePublicQueueStream } from '../realtime/sse';

export const catalogRouter = Router();

const onboardDoctorSchema = z.object({
  fullName: z.string().trim().min(3).max(120),
  email: z.string().trim().email().transform((s) => s.toLowerCase()),
  password: z.string().min(8).max(100),
  branchId: z.string().uuid(),
  specialty: z.string().trim().min(2).max(100),
  qualifications: z.string().trim().min(2).max(160).default('MBBS, FCPS'),
  bio: z.string().trim().max(500).optional(),
  roomNo: z.string().trim().min(2).max(24),
  consultationFeeBdt: z.coerce.number().int().positive().max(50_000),
  avgConsultMin: z.coerce.number().int().min(5).max(60).default(15),
});

catalogRouter.get(
  '/branches',
  asyncHandler(async (_req, res) => {
    const today = todayDhakaIso();
    const { rows } = await query(
      `SELECT b.id, b.code, b.name, b.address, b.phone,
              COUNT(DISTINCT d.id)::int AS active_doctors,
              COUNT(DISTINCT s.id) FILTER (WHERE s.status = 'OPEN' AND s.slot_date = $1::date)::int AS open_slots_today
         FROM branches b
         LEFT JOIN doctors d ON d.branch_id = b.id AND d.active = TRUE
         LEFT JOIN appointment_slots s ON s.branch_id = b.id
        WHERE b.active = TRUE
        GROUP BY b.id
        ORDER BY b.name ASC`,
      [today]
    );
    res.json({ branches: rows });
  })
);

catalogRouter.get(
  '/doctors',
  asyncHandler(async (req, res) => {
    const branchId = typeof req.query.branchId === 'string' && req.query.branchId ? req.query.branchId : null;
    const params: unknown[] = [];
    let where = 'd.active = TRUE';
    if (branchId) {
      params.push(branchId);
      where += ` AND d.branch_id = $${params.length}`;
    }

    const { rows } = await query(
      `SELECT d.id, u.full_name, d.specialty, d.qualifications, d.bio,
              d.room_no, d.consultation_fee_bdt,
              d.avg_consult_min, d.emergency_message, d.branch_id,
              b.name AS branch_name, b.code AS branch_code
         FROM doctors d
         JOIN users u ON u.id = d.user_id
         JOIN branches b ON b.id = d.branch_id
        WHERE ${where}
        ORDER BY b.name, u.full_name`,
      params
    );
    res.json({ doctors: rows });
  })
);

catalogRouter.get(
  '/doctors/:id',
  asyncHandler(async (req, res) => {
    const doctorId = req.params.id;
    const { rows } = await query(
      `SELECT d.id, u.full_name, d.specialty, d.qualifications, d.bio,
              d.room_no, d.consultation_fee_bdt, d.avg_consult_min,
              d.emergency_message, d.branch_id,
              b.name AS branch_name, b.code AS branch_code, b.address AS branch_address, b.phone AS branch_phone
         FROM doctors d
         JOIN users u ON u.id = d.user_id
         JOIN branches b ON b.id = d.branch_id
        WHERE d.id = $1 AND d.active = TRUE`,
      [doctorId]
    );
    if (!rows[0]) {
      throw new AppError(404, 'DOCTOR_NOT_FOUND', 'Doctor profile not found');
    }

    const today = todayDhakaIso();
    const tomorrow = addDaysDhakaIso(1);
    const { rows: slots } = await query(
      `SELECT id, slot_date::text AS slot_date, start_time::text AS start_time,
              end_time::text AS end_time, serial_no, status
         FROM appointment_slots
        WHERE doctor_id = $1 AND slot_date IN ($2::date, $3::date)
        ORDER BY slot_date ASC, start_time ASC`,
      [doctorId, today, tomorrow]
    );

    res.json({ doctor: rows[0], slots });
  })
);

catalogRouter.post(
  '/doctors',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const body = onboardDoctorSchema.parse(req.body);
    const passwordHash = await bcrypt.hash(body.password, 10);
    const today = todayDhakaIso();
    const tomorrow = addDaysDhakaIso(1);

    const created = await withTx(async (client) => {
      const branchRes = await client.query('SELECT id FROM branches WHERE id = $1 AND active = TRUE', [
        body.branchId,
      ]);
      if (!branchRes.rowCount) {
        throw new AppError(404, 'BRANCH_NOT_FOUND', 'Branch not found');
      }

      const dupUser = await client.query('SELECT id FROM users WHERE LOWER(email) = $1', [body.email]);
      if (dupUser.rowCount) {
        throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
      }

      const uRes = await client.query<{ id: string }>(
        `INSERT INTO users (email, password_hash, full_name, role, branch_id)
         VALUES ($1, $2, $3, 'DOCTOR', $4)
         RETURNING id`,
        [body.email, passwordHash, body.fullName, body.branchId]
      );

      const dRes = await client.query(
        `INSERT INTO doctors
           (user_id, branch_id, specialty, qualifications, bio, room_no, consultation_fee_bdt, avg_consult_min)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [
          uRes.rows[0].id,
          body.branchId,
          body.specialty,
          body.qualifications,
          body.bio ?? null,
          body.roomNo,
          body.consultationFeeBdt,
          body.avgConsultMin,
        ]
      );
      const doc = dRes.rows[0];

      const times = [
        ['09:00', '09:20'],
        ['09:20', '09:40'],
        ['09:40', '10:00'],
        ['10:00', '10:20'],
        ['10:20', '10:40'],
        ['10:40', '11:00'],
      ];
      for (const dateStr of [today, tomorrow]) {
        for (let i = 0; i < times.length; i++) {
          await client.query(
            `INSERT INTO appointment_slots (doctor_id, branch_id, slot_date, start_time, end_time, serial_no)
             VALUES ($1, $2, $3::date, $4::time, $5::time, $6)`,
            [doc.id, body.branchId, dateStr, times[i][0], times[i][1], i + 1]
          );
        }
      }

      await writeAudit(client, {
        actor: req.user!,
        branchId: body.branchId,
        entityType: 'doctor',
        entityId: doc.id,
        action: 'DOCTOR_ONBOARDED',
        after: { fullName: body.fullName, specialty: body.specialty, roomNo: body.roomNo },
      });

      return { ...doc, full_name: body.fullName, email: body.email };
    });

    res.status(201).json({ doctor: created, profilePath: `/doctors/${created.id}` });
  })
);

catalogRouter.get(
  '/slots',
  asyncHandler(async (req, res) => {
    const doctorId = typeof req.query.doctorId === 'string' ? req.query.doctorId : null;
    const date =
      typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
        ? req.query.date
        : todayDhakaIso();

    const params: unknown[] = [date];
    let where = 's.slot_date = $1::date';
    if (doctorId) {
      params.push(doctorId);
      where += ` AND s.doctor_id = $${params.length}`;
    }

    const { rows } = await query(
      `SELECT s.id, s.doctor_id, s.branch_id, s.slot_date::text AS slot_date,
              s.start_time::text AS start_time, s.end_time::text AS end_time,
              s.serial_no, s.status, s.delay_minutes, s.version,
              u.full_name AS doctor_name, d.consultation_fee_bdt, d.room_no
         FROM appointment_slots s
         JOIN doctors d ON d.id = s.doctor_id
         JOIN users u ON u.id = d.user_id
        WHERE ${where}
        ORDER BY s.doctor_id, s.start_time ASC`,
      params
    );
    res.json({ date, slots: rows });
  })
);

catalogRouter.get(
  '/lab-tests',
  asyncHandler(async (_req, res) => {
    const { rows } = await query(
      `SELECT id, code, name, department, room_label, price_bdt, unit, reference_range
         FROM lab_tests
        WHERE active = TRUE
        ORDER BY department, name`
    );
    res.json({ tests: rows });
  })
);

catalogRouter.get(
  '/queue/public',
  asyncHandler(async (req, res) => {
    const branchId = typeof req.query.branchId === 'string' && req.query.branchId ? req.query.branchId : undefined;
    const date = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
      ? req.query.date
      : undefined;
    const doctors = await getPublicQueueSnapshot(branchId, date);
    res.json({ updatedAt: new Date().toISOString(), doctors });
  })
);

catalogRouter.get('/events/queue', (req, res) => {
  void handlePublicQueueStream(req, res);
});
