import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { query, withTx } from '../db/pool';
import { queueNotification, writeAudit } from '../lib/audit';
import { assertBranchAccess, requireAuth, requireRole } from '../middleware/auth';
import { AppError, asyncHandler } from '../middleware/errors';
import { emitPatientEvent } from '../realtime/sse';

export const labRouter = Router();

const createLabOrderSchema = z
  .object({
    patientId: z.string().uuid(),
    testId: z.string().uuid().optional(),
    testIds: z.array(z.string().uuid()).min(1).max(15).optional(),
    branchId: z.string().uuid().optional(),
  })
  .refine((v) => Boolean(v.testId || (v.testIds && v.testIds.length > 0)), {
    message: 'Select at least one diagnostic test',
  });

const updateLabOrderSchema = z.object({
  version: z.number().int().positive(),
  status: z.enum(['SAMPLE_COLLECTED', 'PROCESSING', 'PENDING_REVIEW', 'CANCELLED']).optional(),
  sampleCode: z.string().trim().min(3).max(40).optional(),
  resultValue: z.string().trim().max(200).optional(),
  resultSummary: z.string().trim().max(1000).optional(),
  reason: z.string().trim().max(300).optional(),
});

const approveSchema = z.object({
  version: z.number().int().positive(),
  resultSummary: z.string().trim().max(1000).optional(),
});

const batchApproveSchema = z.object({
  items: z
    .array(z.object({ id: z.string().uuid(), version: z.number().int().positive() }))
    .min(1)
    .max(25),
  resultSummary: z.string().trim().max(1000).optional(),
});

const LAB_TRANSITIONS: Record<string, string[]> = {
  ORDERED: ['SAMPLE_COLLECTED', 'CANCELLED'],
  SAMPLE_COLLECTED: ['PROCESSING', 'CANCELLED'],
  PROCESSING: ['PENDING_REVIEW', 'CANCELLED'],
  PENDING_REVIEW: ['PROCESSING', 'CANCELLED'],
  APPROVED: [],
  CANCELLED: [],
};

labRouter.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const status = typeof req.query.status === 'string' && req.query.status ? req.query.status : null;
    const branchId = typeof req.query.branchId === 'string' && req.query.branchId ? req.query.branchId : null;

    const params: unknown[] = [user.role === 'PATIENT'];
    const conditions: string[] = [];

    if (user.role === 'PATIENT') {
      params.push(user.patientId);
      conditions.push(`lo.patient_id = $${params.length}`);
    } else if (user.role === 'DOCTOR') {
      params.push(user.doctorId);
      if (user.branchId) {
        params.push(user.branchId);
        conditions.push(`(lo.doctor_id = $${params.length - 1} OR lo.branch_id = $${params.length})`);
      } else {
        conditions.push(`lo.doctor_id = $${params.length}`);
      }
    } else if (user.role !== 'ADMIN' && user.branchId) {
      params.push(user.branchId);
      conditions.push(`lo.branch_id = $${params.length}`);
    }

    if (status) {
      params.push(status);
      conditions.push(`lo.status = $${params.length}::lab_order_status`);
    }
    if (branchId && user.role === 'ADMIN') {
      params.push(branchId);
      conditions.push(`lo.branch_id = $${params.length}`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await query(
      `SELECT lo.id, lo.order_no, lo.patient_id, lo.branch_id, lo.status, lo.sample_code,
              CASE WHEN $1 AND lo.status <> 'APPROVED' THEN NULL ELSE lo.result_value END AS result_value,
              CASE WHEN $1 AND lo.status <> 'APPROVED' THEN NULL ELSE lo.result_summary END AS result_summary,
              lo.last_edited_by, lo.reviewed_by, lo.approved_at, lo.version,
              lo.created_at, lo.updated_at,
              lt.code AS test_code, lt.name AS test_name, lt.department, lt.room_label,
              lt.unit, lt.reference_range, lt.price_bdt,
              p.full_name AS patient_name, p.mrn AS patient_mrn,
              p.age_years AS patient_age, p.gender AS patient_gender,
              b.name AS branch_name, b.address AS branch_address, b.phone AS branch_phone,
              editor.full_name AS last_edited_by_name,
              reviewer.full_name AS reviewed_by_name
         FROM lab_orders lo
         JOIN lab_tests lt ON lt.id = lo.test_id
         JOIN patients p ON p.id = lo.patient_id
         JOIN branches b ON b.id = lo.branch_id
         LEFT JOIN users editor ON editor.id = lo.last_edited_by
         LEFT JOIN users reviewer ON reviewer.id = lo.reviewed_by
        ${where}
        ORDER BY lo.updated_at DESC
        LIMIT 100`,
      params
    );

    res.json({ labOrders: rows });
  })
);

labRouter.post(
  '/',
  requireAuth,
  requireRole('DOCTOR', 'RECEPTIONIST', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const body = createLabOrderSchema.parse(req.body);
    const user = req.user!;
    const requestedTestIds = Array.from(
      new Set(body.testIds && body.testIds.length > 0 ? body.testIds : [body.testId!])
    );

    const result = await withTx(async (client) => {
      const pRes = await client.query<{ id: string; home_branch_id: string | null }>(
        'SELECT id, home_branch_id FROM patients WHERE id = $1',
        [body.patientId]
      );
      if (!pRes.rows[0]) {
        throw new AppError(404, 'PATIENT_NOT_FOUND', 'Patient not found');
      }

      const tRes = await client.query<{ id: string; name: string; price_bdt: number; room_label: string }>(
        'SELECT id, name, price_bdt, room_label FROM lab_tests WHERE id = ANY($1::uuid[]) AND active = TRUE',
        [requestedTestIds]
      );
      if (tRes.rows.length !== requestedTestIds.length) {
        throw new AppError(404, 'TEST_NOT_FOUND', 'One or more diagnostic tests not found');
      }

      const branchId = body.branchId ?? user.branchId ?? pRes.rows[0].home_branch_id;
      if (!branchId) {
        throw new AppError(400, 'BRANCH_REQUIRED', 'branchId is required');
      }
      if (user.role !== 'ADMIN') {
        assertBranchAccess(user, branchId);
      }

      const orders = [];
      const invoices = [];
      for (const test of tRes.rows) {
        const orderRes = await client.query(
          `INSERT INTO lab_orders (patient_id, branch_id, ordered_by, doctor_id, test_id, status)
           VALUES ($1, $2, $3, $4, $5, 'ORDERED')
           RETURNING *`,
          [body.patientId, branchId, user.id, user.doctorId ?? null, test.id]
        );
        const order = orderRes.rows[0];
        const invRes = await client.query(
          `INSERT INTO invoices (patient_id, branch_id, lab_order_id, description, subtotal_bdt, status)
           VALUES ($1, $2, $3, $4, $5, 'UNPAID')
           RETURNING id, invoice_no, subtotal_bdt, status`,
          [body.patientId, branchId, order.id, `Lab Test: ${test.name}`, test.price_bdt]
        );
        await writeAudit(client, {
          actor: user,
          branchId,
          entityType: 'lab_order',
          entityId: order.id,
          action: 'LAB_ORDER_CREATED',
          after: {
            orderNo: order.order_no,
            testName: test.name,
            roomLabel: test.room_label,
            invoiceNo: invRes.rows[0].invoice_no,
          },
        });
        orders.push(order);
        invoices.push(invRes.rows[0]);
      }

      return { order: orders[0], invoice: invoices[0], orders, invoices };
    });

    res.status(201).json(result);
  })
);

labRouter.patch(
  '/:id',
  requireAuth,
  requireRole('LAB_TECH', 'PATHOLOGIST', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const orderId = req.params.id;
    const body = updateLabOrderSchema.parse(req.body);
    const user = req.user!;

    const updated = await withTx(async (client) => {
      const existingRes = await client.query(
        `SELECT * FROM lab_orders WHERE id = $1 FOR UPDATE`,
        [orderId]
      );
      const current = existingRes.rows[0];
      if (!current) {
        throw new AppError(404, 'NOT_FOUND', 'Lab order not found');
      }
      assertBranchAccess(user, current.branch_id);

      if (current.status === 'APPROVED') {
        throw new AppError(400, 'REPORT_LOCKED', 'Approved reports cannot be edited');
      }

      if (current.version !== body.version) {
        throw new AppError(
          409,
          'VERSION_CONFLICT',
          'This lab record was modified by another staff member. Review the latest version before saving.',
          { current }
        );
      }

      const nextStatus = body.status ?? current.status;
      if (nextStatus !== current.status) {
        const allowed = LAB_TRANSITIONS[current.status] ?? [];
        if (!allowed.includes(nextStatus)) {
          throw new AppError(
            400,
            'INVALID_TRANSITION',
            `Cannot move lab order from ${current.status} to ${nextStatus}`
          );
        }
      }

      const nextValue = body.resultValue !== undefined ? body.resultValue : current.result_value;
      const nextSummary = body.resultSummary !== undefined ? body.resultSummary : current.result_summary;
      if (nextStatus === 'PENDING_REVIEW' && (!nextValue || String(nextValue).trim().length === 0)) {
        throw new AppError(400, 'RESULT_REQUIRED', 'Enter a result value before submitting for review');
      }

      let sampleCode = body.sampleCode ?? current.sample_code;
      if (nextStatus === 'SAMPLE_COLLECTED' && !sampleCode) {
        sampleCode = `SMP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      }

      const resUpdate = await client.query(
        `UPDATE lab_orders
            SET status = $1,
                sample_code = $2,
                result_value = $3,
                result_summary = $4,
                last_edited_by = $5,
                version = version + 1,
                updated_at = NOW()
          WHERE id = $6 AND version = $7
          RETURNING *`,
        [nextStatus, sampleCode, nextValue, nextSummary, user.id, orderId, body.version]
      );

      if (!resUpdate.rows[0]) {
        throw new AppError(409, 'VERSION_CONFLICT', 'Concurrent update detected. Please reload.');
      }

      await writeAudit(client, {
        actor: user,
        branchId: current.branch_id,
        entityType: 'lab_order',
        entityId: orderId,
        action: `LAB_STATUS_${nextStatus}`,
        reason: body.reason ?? null,
        before: {
          status: current.status,
          sampleCode: current.sample_code,
          resultValue: current.result_value,
          version: current.version,
        },
        after: {
          status: resUpdate.rows[0].status,
          sampleCode: resUpdate.rows[0].sample_code,
          resultValue: resUpdate.rows[0].result_value,
          version: resUpdate.rows[0].version,
        },
      });

      return resUpdate.rows[0];
    });

    emitPatientEvent(updated.patient_id, 'lab_update', {
      labOrderId: updated.id,
      orderNo: updated.order_no,
      status: updated.status,
    });

    res.json({ labOrder: updated });
  })
);

labRouter.post(
  '/:id/approve',
  requireAuth,
  requireRole('PATHOLOGIST'),
  asyncHandler(async (req, res) => {
    const orderId = req.params.id;
    const body = approveSchema.parse(req.body);
    const user = req.user!;

    const result = await withTx(async (client) => {
      const existingRes = await client.query(
        `SELECT lo.*, lt.name AS test_name
           FROM lab_orders lo
           JOIN lab_tests lt ON lt.id = lo.test_id
          WHERE lo.id = $1
          FOR UPDATE OF lo`,
        [orderId]
      );
      const current = existingRes.rows[0];
      if (!current) {
        throw new AppError(404, 'NOT_FOUND', 'Lab order not found');
      }
      assertBranchAccess(user, current.branch_id);

      if (current.version !== body.version) {
        throw new AppError(
          409,
          'VERSION_CONFLICT',
          'This report was updated before approval. Reload and review the latest version.',
          { current }
        );
      }

      if (current.status !== 'PENDING_REVIEW') {
        throw new AppError(400, 'INVALID_STATE', 'Only PENDING_REVIEW orders can be approved');
      }

      if (current.last_edited_by && current.last_edited_by === user.id) {
        throw new AppError(
          403,
          'SELF_APPROVAL_BLOCKED',
          'Separation of duties: the reviewer cannot approve a result they entered themselves.'
        );
      }

      const approvedRes = await client.query(
        `UPDATE lab_orders
            SET status = 'APPROVED',
                result_summary = COALESCE($1, result_summary),
                reviewed_by = $2,
                approved_at = NOW(),
                version = version + 1,
                updated_at = NOW()
          WHERE id = $3 AND version = $4
          RETURNING *`,
        [body.resultSummary ?? null, user.id, orderId, body.version]
      );
      const approved = approvedRes.rows[0];

      await queueNotification(client, {
        patientId: current.patient_id,
        eventType: 'REPORT_READY',
        title: `Lab report ready: ${current.test_name}`,
        body: `Your approved report (${current.order_no}) for ${current.test_name} is now available in your patient portal across all BD Diagnostic Center branches.`,
        channels: ['IN_APP', 'SMS_SIM', 'EMAIL_SIM'],
      });

      await writeAudit(client, {
        actor: user,
        branchId: current.branch_id,
        entityType: 'lab_order',
        entityId: orderId,
        action: 'LAB_REPORT_APPROVED',
        before: { status: current.status, version: current.version },
        after: { status: approved.status, reviewedBy: user.id, version: approved.version },
      });

      return { approved, testName: current.test_name };
    });

    emitPatientEvent(result.approved.patient_id, 'report_ready', {
      labOrderId: result.approved.id,
      orderNo: result.approved.order_no,
      testName: result.testName,
    });

    res.json({ labOrder: result.approved });
  })
);

labRouter.post(
  '/batch-approve',
  requireAuth,
  requireRole('PATHOLOGIST'),
  asyncHandler(async (req, res) => {
    const body = batchApproveSchema.parse(req.body);
    const user = req.user!;

    const approvedList = await withTx(async (client) => {
      const results: Array<{
        approved: { id: string; order_no: string; patient_id: string };
        testName: string;
      }> = [];

      for (const item of body.items) {
        const existingRes = await client.query(
          `SELECT lo.*, lt.name AS test_name
             FROM lab_orders lo
             JOIN lab_tests lt ON lt.id = lo.test_id
            WHERE lo.id = $1
            FOR UPDATE OF lo`,
          [item.id]
        );
        const current = existingRes.rows[0];
        if (!current) {
          throw new AppError(404, 'NOT_FOUND', 'One of the selected lab orders was not found');
        }
        assertBranchAccess(user, current.branch_id);

        if (current.version !== item.version) {
          throw new AppError(
            409,
            'VERSION_CONFLICT',
            `Order ${current.order_no} was updated by another colleague. Please reload before approving.`,
            { current }
          );
        }
        if (current.status !== 'PENDING_REVIEW') {
          throw new AppError(400, 'INVALID_STATE', `Order ${current.order_no} is not awaiting review`);
        }
        if (current.last_edited_by && current.last_edited_by === user.id) {
          throw new AppError(
            403,
            'SELF_APPROVAL_BLOCKED',
            `Separation of duties: cannot approve ${current.order_no} after editing it.`
          );
        }

        const approvedRes = await client.query(
          `UPDATE lab_orders
              SET status = 'APPROVED',
                  result_summary = COALESCE($1, result_summary),
                  reviewed_by = $2,
                  approved_at = NOW(),
                  version = version + 1,
                  updated_at = NOW()
            WHERE id = $3 AND version = $4
            RETURNING *`,
          [body.resultSummary ?? null, user.id, item.id, item.version]
        );
        const approved = approvedRes.rows[0];

        await queueNotification(client, {
          patientId: current.patient_id,
          eventType: 'REPORT_READY',
          title: `Lab report ready: ${current.test_name}`,
          body: `Your approved report (${current.order_no}) for ${current.test_name} is now ready across all BD Diagnostic Center branches.`,
          channels: ['IN_APP', 'SMS_SIM', 'EMAIL_SIM'],
        });

        await writeAudit(client, {
          actor: user,
          branchId: current.branch_id,
          entityType: 'lab_order',
          entityId: item.id,
          action: 'LAB_REPORT_BATCH_APPROVED',
          before: { status: current.status, version: current.version },
          after: { status: approved.status, reviewedBy: user.id, version: approved.version },
        });

        results.push({ approved, testName: current.test_name });
      }
      return results;
    });

    for (const item of approvedList) {
      emitPatientEvent(item.approved.patient_id, 'report_ready', {
        labOrderId: item.approved.id,
        orderNo: item.approved.order_no,
        testName: item.testName,
      });
    }

    res.json({
      approvedCount: approvedList.length,
      labOrders: approvedList.map((r) => r.approved),
    });
  })
);
