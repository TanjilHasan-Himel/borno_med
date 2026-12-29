import { Router } from 'express';
import { PoolClient } from 'pg';
import { z } from 'zod';
import { getEnv } from '../config/env';
import { query, withTx } from '../db/pool';
import { writeAudit } from '../lib/audit';
import { assertBranchAccess, assertCanAccessPatient, requireAuth, requireRole } from '../middleware/auth';
import { AppError, asyncHandler } from '../middleware/errors';

export const billingRouter = Router();

const paymentSchema = z.object({
  amountBdt: z.number().int().positive().max(1_000_000),
  method: z.enum(['CASH', 'BKASH', 'CARD', 'BANK']).default('CASH'),
  reference: z.string().trim().max(100).optional(),
  note: z.string().trim().max(300).optional(),
});

const refundSchema = z.object({
  amountBdt: z.number().int().positive().max(1_000_000),
  method: z.enum(['CASH', 'BKASH', 'CARD', 'BANK']).default('CASH'),
  note: z.string().trim().min(4).max(300),
});

const discountSchema = z.object({
  discountBdt: z.number().int().min(0).max(1_000_000),
  reason: z.string().trim().min(4).max(300),
  expectedVersion: z.number().int().positive().optional(),
});

interface InvoiceLedgerSummary {
  id: string;
  invoice_no: string;
  patient_id: string;
  branch_id: string;
  subtotal_bdt: number;
  discount_bdt: number;
  discount_reason: string | null;
  status: string;
  version: number;
  paid_bdt: number;
  refunded_bdt: number;
  net_total_bdt: number;
  net_paid_bdt: number;
  due_bdt: number;
}

function deriveStatus(netTotal: number, paid: number, refunded: number): string {
  const netPaid = paid - refunded;
  if (refunded > 0 && netPaid === 0) return 'REFUNDED';
  if (netPaid >= netTotal) return 'PAID';
  if (netPaid > 0) return 'PARTIAL';
  return 'UNPAID';
}

async function lockInvoiceLedger(client: PoolClient, invoiceId: string): Promise<InvoiceLedgerSummary> {
  const invRes = await client.query(
    `SELECT * FROM invoices WHERE id = $1 FOR UPDATE`,
    [invoiceId]
  );
  const inv = invRes.rows[0];
  if (!inv) {
    throw new AppError(404, 'NOT_FOUND', 'Invoice not found');
  }

  const aggRes = await client.query<{ paid_bdt: number; refunded_bdt: number }>(
    `SELECT COALESCE(SUM(CASE WHEN type = 'PAYMENT' THEN amount_bdt ELSE 0 END), 0)::int AS paid_bdt,
            COALESCE(SUM(CASE WHEN type = 'REFUND' THEN amount_bdt ELSE 0 END), 0)::int AS refunded_bdt
       FROM payment_transactions
      WHERE invoice_id = $1`,
    [invoiceId]
  );
  const paid = aggRes.rows[0].paid_bdt;
  const refunded = aggRes.rows[0].refunded_bdt;
  const netTotal = inv.subtotal_bdt - inv.discount_bdt;
  const netPaid = paid - refunded;

  return {
    ...inv,
    paid_bdt: paid,
    refunded_bdt: refunded,
    net_total_bdt: netTotal,
    net_paid_bdt: netPaid,
    due_bdt: Math.max(0, netTotal - netPaid),
  };
}

billingRouter.get(
  '/',
  requireAuth,
  requireRole('PATIENT', 'RECEPTIONIST', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const params: unknown[] = [];
    const conditions: string[] = [];

    if (user.role === 'PATIENT') {
      params.push(user.patientId);
      conditions.push(`i.patient_id = $${params.length}`);
    } else if (user.role !== 'ADMIN' && user.branchId) {
      params.push(user.branchId);
      conditions.push(`i.branch_id = $${params.length}`);
    }

    const status = typeof req.query.status === 'string' && req.query.status ? req.query.status : null;
    if (status) {
      params.push(status);
      conditions.push(`i.status = $${params.length}::invoice_status`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await query(
      `SELECT i.id, i.invoice_no, i.patient_id, i.branch_id, i.description,
              i.subtotal_bdt, i.discount_bdt, i.discount_reason, i.status, i.version,
              i.created_at, i.updated_at,
              p.full_name AS patient_name, p.mrn AS patient_mrn,
              b.name AS branch_name,
              COALESCE(SUM(CASE WHEN pt.type = 'PAYMENT' THEN pt.amount_bdt ELSE 0 END), 0)::int AS paid_bdt,
              COALESCE(SUM(CASE WHEN pt.type = 'REFUND' THEN pt.amount_bdt ELSE 0 END), 0)::int AS refunded_bdt
         FROM invoices i
         JOIN patients p ON p.id = i.patient_id
         JOIN branches b ON b.id = i.branch_id
         LEFT JOIN payment_transactions pt ON pt.invoice_id = i.id
        ${where}
        GROUP BY i.id, p.full_name, p.mrn, b.name
        ORDER BY i.created_at DESC
        LIMIT 100`,
      params
    );

    const invoices = rows.map((inv) => {
      const netTotal = inv.subtotal_bdt - inv.discount_bdt;
      const netPaid = inv.paid_bdt - inv.refunded_bdt;
      return {
        ...inv,
        net_total_bdt: netTotal,
        net_paid_bdt: netPaid,
        due_bdt: Math.max(0, netTotal - netPaid),
      };
    });

    res.json({ invoices });
  })
);

billingRouter.get(
  '/:id',
  requireAuth,
  requireRole('PATIENT', 'RECEPTIONIST', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const invoiceId = req.params.id;
    const { rows } = await query(
      `SELECT i.*, p.full_name AS patient_name, p.mrn AS patient_mrn, b.name AS branch_name
         FROM invoices i
         JOIN patients p ON p.id = i.patient_id
         JOIN branches b ON b.id = i.branch_id
        WHERE i.id = $1`,
      [invoiceId]
    );
    const inv = rows[0];
    if (!inv) {
      throw new AppError(404, 'NOT_FOUND', 'Invoice not found');
    }

    assertCanAccessPatient(req.user!, inv.patient_id);
    if (req.user!.role !== 'PATIENT') {
      assertBranchAccess(req.user!, inv.branch_id);
    }

    const { rows: transactions } = await query(
      `SELECT pt.id, pt.type, pt.amount_bdt, pt.method, pt.reference, pt.note, pt.created_at,
              u.full_name AS recorded_by_name
         FROM payment_transactions pt
         JOIN users u ON u.id = pt.recorded_by
        WHERE pt.invoice_id = $1
        ORDER BY pt.created_at ASC`,
      [invoiceId]
    );

    const paid = transactions
      .filter((t) => t.type === 'PAYMENT')
      .reduce((sum, t) => sum + Number(t.amount_bdt), 0);
    const refunded = transactions
      .filter((t) => t.type === 'REFUND')
      .reduce((sum, t) => sum + Number(t.amount_bdt), 0);
    const netTotal = inv.subtotal_bdt - inv.discount_bdt;
    const netPaid = paid - refunded;

    res.json({
      invoice: {
        ...inv,
        paid_bdt: paid,
        refunded_bdt: refunded,
        net_total_bdt: netTotal,
        net_paid_bdt: netPaid,
        due_bdt: Math.max(0, netTotal - netPaid),
      },
      transactions,
    });
  })
);

billingRouter.patch(
  '/:id/discount',
  requireAuth,
  requireRole('RECEPTIONIST', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const invoiceId = req.params.id;
    const body = discountSchema.parse(req.body);
    const user = req.user!;

    const updated = await withTx(async (client) => {
      const inv = await lockInvoiceLedger(client, invoiceId);
      assertBranchAccess(user, inv.branch_id);

      if (body.expectedVersion !== undefined && inv.version !== body.expectedVersion) {
        throw new AppError(409, 'VERSION_CONFLICT', 'Invoice changed concurrently. Please reload.', {
          current: inv,
        });
      }

      if (body.discountBdt > inv.subtotal_bdt) {
        throw new AppError(400, 'DISCOUNT_TOO_HIGH', 'Discount cannot exceed invoice subtotal');
      }

      if (user.role !== 'ADMIN') {
        const maxPct = getEnv().MAX_DISCOUNT_PERCENT;
        const maxAllowed = Math.floor((inv.subtotal_bdt * maxPct) / 100);
        if (body.discountBdt > maxAllowed) {
          throw new AppError(
            403,
            'DISCOUNT_LIMIT_EXCEEDED',
            `Receptionist discounts are capped at ${maxPct}% (৳${maxAllowed}). Contact admin for higher waivers.`
          );
        }
      }

      const newNetTotal = inv.subtotal_bdt - body.discountBdt;
      if (newNetTotal < inv.net_paid_bdt) {
        throw new AppError(
          400,
          'DISCOUNT_BELOW_PAID',
          'Discount reduces total below amount already paid. Issue a refund first.'
        );
      }

      const nextStatus = deriveStatus(newNetTotal, inv.paid_bdt, inv.refunded_bdt);
      await client.query(
        `UPDATE invoices
            SET discount_bdt = $1,
                discount_reason = $2,
                status = $3::invoice_status,
                version = version + 1,
                updated_at = NOW()
          WHERE id = $4`,
        [body.discountBdt, body.reason, nextStatus, invoiceId]
      );

      await writeAudit(client, {
        actor: user,
        branchId: inv.branch_id,
        entityType: 'invoice',
        entityId: invoiceId,
        action: 'INVOICE_DISCOUNT_APPLIED',
        reason: body.reason,
        before: { discountBdt: inv.discount_bdt, status: inv.status },
        after: { discountBdt: body.discountBdt, status: nextStatus },
      });

      return lockInvoiceLedger(client, invoiceId);
    });

    res.json({ invoice: updated });
  })
);

billingRouter.post(
  '/:id/payments',
  requireAuth,
  requireRole('RECEPTIONIST', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const invoiceId = req.params.id;
    const body = paymentSchema.parse(req.body);
    const user = req.user!;

    const result = await withTx(async (client) => {
      const inv = await lockInvoiceLedger(client, invoiceId);
      assertBranchAccess(user, inv.branch_id);

      if (body.amountBdt > inv.due_bdt) {
        throw new AppError(
          400,
          'OVERPAYMENT',
          `Payment (৳${body.amountBdt}) exceeds remaining due balance (৳${inv.due_bdt}).`
        );
      }

      const txRes = await client.query(
        `INSERT INTO payment_transactions (invoice_id, type, amount_bdt, method, reference, note, recorded_by)
         VALUES ($1, 'PAYMENT', $2, $3, $4, $5, $6)
         RETURNING *`,
        [invoiceId, body.amountBdt, body.method, body.reference ?? null, body.note ?? null, user.id]
      );

      const nextStatus = deriveStatus(inv.net_total_bdt, inv.paid_bdt + body.amountBdt, inv.refunded_bdt);
      await client.query(
        `UPDATE invoices SET status = $1::invoice_status, version = version + 1, updated_at = NOW() WHERE id = $2`,
        [nextStatus, invoiceId]
      );

      await writeAudit(client, {
        actor: user,
        branchId: inv.branch_id,
        entityType: 'invoice',
        entityId: invoiceId,
        action: 'PAYMENT_RECORDED',
        before: { paidBdt: inv.paid_bdt, dueBdt: inv.due_bdt, status: inv.status },
        after: { amountBdt: body.amountBdt, method: body.method, status: nextStatus },
      });

      const updated = await lockInvoiceLedger(client, invoiceId);
      return { invoice: updated, transaction: txRes.rows[0] };
    });

    res.status(201).json(result);
  })
);

billingRouter.post(
  '/:id/refunds',
  requireAuth,
  requireRole('RECEPTIONIST', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const invoiceId = req.params.id;
    const body = refundSchema.parse(req.body);
    const user = req.user!;

    const result = await withTx(async (client) => {
      const inv = await lockInvoiceLedger(client, invoiceId);
      assertBranchAccess(user, inv.branch_id);

      if (body.amountBdt > inv.net_paid_bdt) {
        throw new AppError(
          400,
          'REFUND_EXCEEDS_PAID',
          `Refund (৳${body.amountBdt}) exceeds net collected amount (৳${inv.net_paid_bdt}).`
        );
      }

      const txRes = await client.query(
        `INSERT INTO payment_transactions (invoice_id, type, amount_bdt, method, note, recorded_by)
         VALUES ($1, 'REFUND', $2, $3, $4, $5)
         RETURNING *`,
        [invoiceId, body.amountBdt, body.method, body.note, user.id]
      );

      const nextStatus = deriveStatus(inv.net_total_bdt, inv.paid_bdt, inv.refunded_bdt + body.amountBdt);
      await client.query(
        `UPDATE invoices SET status = $1::invoice_status, version = version + 1, updated_at = NOW() WHERE id = $2`,
        [nextStatus, invoiceId]
      );

      await writeAudit(client, {
        actor: user,
        branchId: inv.branch_id,
        entityType: 'invoice',
        entityId: invoiceId,
        action: 'REFUND_RECORDED',
        reason: body.note,
        before: { refundedBdt: inv.refunded_bdt, netPaidBdt: inv.net_paid_bdt, status: inv.status },
        after: { amountBdt: body.amountBdt, status: nextStatus },
      });

      const updated = await lockInvoiceLedger(client, invoiceId);
      return { invoice: updated, transaction: txRes.rows[0] };
    });

    res.status(201).json(result);
  })
);
