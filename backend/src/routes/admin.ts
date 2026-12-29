import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { query, withTx } from '../db/pool';
import { writeAudit } from '../lib/audit';
import { todayDhakaIso } from '../lib/date';
import { requireAuth, requireRole } from '../middleware/auth';
import { AppError, asyncHandler } from '../middleware/errors';
import { handlePatientStream } from '../realtime/sse';

export const adminRouter = Router();

const onboardStaffSchema = z.object({
  fullName: z.string().trim().min(3).max(120),
  email: z.string().trim().email().transform((s) => s.toLowerCase()),
  password: z.string().min(8).max(100),
  role: z.enum(['RECEPTIONIST', 'LAB_TECH', 'PATHOLOGIST', 'ADMIN']),
  branchId: z.string().uuid().optional().nullable(),
});

adminRouter.get(
  '/analytics/summary',
  requireAuth,
  requireRole('RECEPTIONIST', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const today = todayDhakaIso();
    const branchFilter = user.role === 'ADMIN' ? null : user.branchId;
    const params = branchFilter ? [today, branchFilter] : [today];
    const branchClause = branchFilter ? 'WHERE b.id = $2' : 'WHERE b.active = TRUE';

    const { rows: branches } = await query(
      `SELECT b.id, b.code, b.name,
              (SELECT COUNT(*)::int FROM appointments a
                 JOIN appointment_slots s ON s.id = a.slot_id
                WHERE a.branch_id = b.id AND s.slot_date = $1::date AND a.status <> 'CANCELLED') AS appointments_today,
              (SELECT COUNT(*)::int FROM appointments a
                 JOIN appointment_slots s ON s.id = a.slot_id
                WHERE a.branch_id = b.id AND s.slot_date = $1::date AND a.status = 'COMPLETED') AS completed_today,
              (SELECT COUNT(*)::int FROM lab_orders lo
                WHERE lo.branch_id = b.id AND lo.status IN ('ORDERED', 'SAMPLE_COLLECTED', 'PROCESSING', 'PENDING_REVIEW')) AS lab_pending,
              (SELECT COUNT(*)::int FROM lab_orders lo
                WHERE lo.branch_id = b.id AND lo.status = 'APPROVED') AS lab_approved,
              (SELECT COALESCE(AVG(EXTRACT(EPOCH FROM (lo.approved_at - lo.created_at)) / 60.0), 0)::int
                 FROM lab_orders lo
                WHERE lo.branch_id = b.id AND lo.status = 'APPROVED' AND lo.approved_at IS NOT NULL) AS avg_lab_turnaround_min,
              (SELECT COALESCE(SUM(CASE WHEN pt.type = 'PAYMENT' THEN pt.amount_bdt ELSE -pt.amount_bdt END), 0)::int
                 FROM payment_transactions pt
                 JOIN invoices i ON i.id = pt.invoice_id
                WHERE i.branch_id = b.id) AS net_collected_bdt,
              (SELECT COALESCE(SUM(GREATEST(0, (i.subtotal_bdt - i.discount_bdt) - COALESCE(led.net_paid, 0))), 0)::int
                 FROM invoices i
                 LEFT JOIN (
                   SELECT invoice_id,
                          SUM(CASE WHEN type = 'PAYMENT' THEN amount_bdt ELSE -amount_bdt END)::int AS net_paid
                     FROM payment_transactions
                    GROUP BY invoice_id
                 ) led ON led.invoice_id = i.id
                WHERE i.branch_id = b.id) AS total_due_bdt
         FROM branches b
        ${branchClause}
        ORDER BY b.name ASC`,
      params
    );

    const totals = branches.reduce(
      (acc, b) => ({
        appointmentsToday: acc.appointmentsToday + Number(b.appointments_today),
        completedToday: acc.completedToday + Number(b.completed_today),
        labPending: acc.labPending + Number(b.lab_pending),
        labApproved: acc.labApproved + Number(b.lab_approved),
        netCollectedBdt: acc.netCollectedBdt + Number(b.net_collected_bdt),
        totalDueBdt: acc.totalDueBdt + Number(b.total_due_bdt),
      }),
      {
        appointmentsToday: 0,
        completedToday: 0,
        labPending: 0,
        labApproved: 0,
        netCollectedBdt: 0,
        totalDueBdt: 0,
      }
    );

    res.json({ date: today, totals, branches });
  })
);

adminRouter.get(
  '/audit-logs',
  requireAuth,
  requireRole('RECEPTIONIST', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const entityType = typeof req.query.entityType === 'string' && req.query.entityType ? req.query.entityType : null;
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);

    const params: unknown[] = [];
    const conditions: string[] = [];
    if (user.role !== 'ADMIN' && user.branchId) {
      params.push(user.branchId);
      conditions.push(`al.branch_id = $${params.length}`);
    }
    if (entityType) {
      params.push(entityType);
      conditions.push(`al.entity_type = $${params.length}`);
    }
    params.push(limit);

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await query(
      `SELECT al.id, al.actor_role, al.entity_type, al.entity_id, al.action,
              al.reason, al.before_json, al.after_json,
              al.geo_country, al.geo_region, al.geo_city,
              LEFT(al.ip_hash, 10) AS ip_hash_short,
              al.created_at,
              u.full_name AS actor_name, b.name AS branch_name
         FROM audit_logs al
         LEFT JOIN users u ON u.id = al.actor_id
         LEFT JOIN branches b ON b.id = al.branch_id
        ${where}
        ORDER BY al.created_at DESC
        LIMIT $${params.length}`,
      params
    );

    res.json({ auditLogs: rows });
  })
);

adminRouter.get(
  '/notifications',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);

    if (user.role === 'PATIENT') {
      const { rows } = await query(
        `SELECT id, channel, event_type, title, body, status, created_at, sent_at
           FROM notification_outbox
          WHERE patient_id = $1
          ORDER BY created_at DESC
          LIMIT $2`,
        [user.patientId, limit]
      );
      res.json({ notifications: rows });
      return;
    }

    if (!['RECEPTIONIST', 'ADMIN'].includes(user.role)) {
      res.status(403).json({ error: 'Forbidden', code: 'FORBIDDEN' });
      return;
    }

    const params: unknown[] = [];
    let branchFilterSql = '';
    if (user.role === 'RECEPTIONIST' && user.branchId) {
      params.push(user.branchId);
      branchFilterSql = `WHERE (
        p.home_branch_id = $1
        OR EXISTS (SELECT 1 FROM appointments a WHERE a.patient_id = p.id AND a.branch_id = $1)
        OR EXISTS (SELECT 1 FROM lab_orders lo WHERE lo.patient_id = p.id AND lo.branch_id = $1)
      )`;
    }
    params.push(limit);

    const { rows } = await query(
      `SELECT n.id, n.channel, n.event_type, n.title, n.body, n.status, n.attempts,
              n.created_at, n.sent_at, p.full_name AS patient_name, p.mrn AS patient_mrn
         FROM notification_outbox n
         JOIN patients p ON p.id = n.patient_id
        ${branchFilterSql}
        ORDER BY n.created_at DESC
        LIMIT $${params.length}`,
      params
    );
    res.json({ notifications: rows });
  })
);

adminRouter.get(
  '/audit-logs/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const params: unknown[] = [user.id];
    let scopeSql = 'al.actor_id = $1';
    if (user.role === 'PATIENT' && user.patientId) {
      params.push(user.patientId);
      scopeSql = `(al.actor_id = $1 OR (al.entity_type = 'patient' AND al.entity_id = $2))`;
    }

    const { rows } = await query(
      `SELECT al.id, al.actor_role, al.entity_type, al.entity_id, al.action,
              al.reason, al.geo_country, al.geo_city,
              LEFT(al.ip_hash, 10) AS ip_hash_short, al.created_at,
              b.name AS branch_name
         FROM audit_logs al
         LEFT JOIN branches b ON b.id = al.branch_id
        WHERE ${scopeSql}
        ORDER BY al.created_at DESC
        LIMIT 30`,
      params
    );
    res.json({ auditLogs: rows });
  })
);

adminRouter.get(
  '/staff',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (_req, res) => {
    const { rows } = await query(
      `SELECT u.id, u.full_name, u.email, u.role, u.branch_id, u.active, u.created_at,
              b.name AS branch_name, d.id AS doctor_id,
              COUNT(al.id)::int AS audit_count
         FROM users u
         LEFT JOIN branches b ON b.id = u.branch_id
         LEFT JOIN doctors d ON d.user_id = u.id
         LEFT JOIN audit_logs al ON al.actor_id = u.id
        WHERE u.role <> 'PATIENT'
        GROUP BY u.id, b.name, d.id
        ORDER BY u.role ASC, u.full_name ASC`
    );
    res.json({ staff: rows });
  })
);

adminRouter.post(
  '/staff',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const body = onboardStaffSchema.parse(req.body);
    const branchId = body.role === 'ADMIN' ? null : body.branchId ?? null;
    if (body.role !== 'ADMIN' && !branchId) {
      throw new AppError(400, 'BRANCH_REQUIRED', 'branchId is required for branch staff roles');
    }

    const passwordHash = await bcrypt.hash(body.password, 10);
    const created = await withTx(async (client) => {
      if (branchId) {
        const br = await client.query('SELECT id FROM branches WHERE id = $1 AND active = TRUE', [branchId]);
        if (!br.rowCount) {
          throw new AppError(404, 'BRANCH_NOT_FOUND', 'Branch not found');
        }
      }
      const dup = await client.query('SELECT id FROM users WHERE LOWER(email) = $1', [body.email]);
      if (dup.rowCount) {
        throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
      }

      const { rows } = await client.query(
        `INSERT INTO users (email, password_hash, full_name, role, branch_id)
         VALUES ($1, $2, $3, $4::user_role, $5)
         RETURNING id, email, full_name, role, branch_id, active, created_at`,
        [body.email, passwordHash, body.fullName, body.role, branchId]
      );

      await writeAudit(client, {
        actor: req.user!,
        branchId,
        entityType: 'user',
        entityId: rows[0].id,
        action: 'STAFF_ONBOARDED',
        after: { fullName: body.fullName, email: body.email, role: body.role },
      });

      return rows[0];
    });

    res.status(201).json({ staffMember: created });
  })
);

adminRouter.post(
  '/notifications/process',
  requireAuth,
  requireRole('RECEPTIONIST', 'ADMIN'),
  asyncHandler(async (_req, res) => {
    // Simulated delivery worker using SKIP LOCKED so concurrent workers never double-send.
    const processed = await withTx(async (client) => {
      const picked = await client.query<{ id: string }>(
        `SELECT id
           FROM notification_outbox
          WHERE status = 'QUEUED'
          ORDER BY created_at ASC
          LIMIT 50
          FOR UPDATE SKIP LOCKED`
      );
      if (picked.rows.length === 0) return 0;

      const ids = picked.rows.map((r) => r.id);
      await client.query(
        `UPDATE notification_outbox
            SET status = 'SENT',
                attempts = attempts + 1,
                sent_at = NOW()
          WHERE id = ANY($1::uuid[])`,
        [ids]
      );
      return ids.length;
    });

    res.json({ processed });
  })
);

adminRouter.get('/events/patient', requireAuth, (req, res) => {
  handlePatientStream(req, res);
});
