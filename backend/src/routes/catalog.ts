import { Router } from 'express';
import { query } from '../db/pool';
import { todayDhakaIso } from '../lib/date';
import { getPublicQueueSnapshot } from '../lib/queue';
import { asyncHandler } from '../middleware/errors';
import { handlePublicQueueStream } from '../realtime/sse';

export const catalogRouter = Router();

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
      `SELECT d.id, u.full_name, d.specialty, d.room_no, d.consultation_fee_bdt,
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
      `SELECT id, code, name, department, price_bdt, unit, reference_range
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
