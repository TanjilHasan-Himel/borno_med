import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import crypto from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { closePool, query, withTx } from '../src/db/pool';

dotenv.config();

const hasDb = Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
const describeDb = hasDb ? describe : describe.skip;

describeDb('CareBridge critical business logic (real PostgreSQL)', () => {
  const runId = crypto.randomBytes(4).toString('hex');
  let app: ReturnType<typeof createApp>;
  const testDate = '2027-06-15';

  let branchId = '';
  let otherBranchId = '';
  let doctorId = '';
  let labTestId = '';
  let slotIds: string[] = [];

  let adminToken = '';
  let receptionToken = '';
  let doctorToken = '';
  let labTechToken = '';
  let pathoToken = '';
  let patient1Token = '';
  let patient2Token = '';

  let patient1Id = '';
  let patient2Id = '';
  let createdUserIds: string[] = [];
  let createdPatientIds: string[] = [];
  let createdOrderIds: string[] = [];

  async function loginAs(email: string, password: string): Promise<string> {
    const res = await request(app).post('/api/auth/login').send({ email, password });
    expect(res.status).toBe(200);
    return res.body.token as string;
  }

  beforeAll(async () => {
    app = createApp();
    const pw = 'TestPass@1234';
    const hash = await bcrypt.hash(pw, 10);

    await withTx(async (client) => {
      const b1 = await client.query<{ id: string }>(
        `INSERT INTO branches (code, name, address, phone)
         VALUES ($1, $2, 'Test Addr 1', '02-0001') RETURNING id`,
        [`T${runId.slice(0, 4)}`.toUpperCase(), `Test Branch A ${runId}`]
      );
      branchId = b1.rows[0].id;

      const b2 = await client.query<{ id: string }>(
        `INSERT INTO branches (code, name, address, phone)
         VALUES ($1, $2, 'Test Addr 2', '02-0002') RETURNING id`,
        [`U${runId.slice(0, 4)}`.toUpperCase(), `Test Branch B ${runId}`]
      );
      otherBranchId = b2.rows[0].id;

      const makeUser = async (tag: string, role: string, bId: string | null) => {
        const res = await client.query<{ id: string }>(
          `INSERT INTO users (email, password_hash, full_name, role, branch_id)
           VALUES ($1, $2, $3, $4::user_role, $5) RETURNING id`,
          [`${tag}-${runId}@test.local`, hash, `${tag} ${runId}`, role, bId]
        );
        createdUserIds.push(res.rows[0].id);
        return res.rows[0].id;
      };

      await makeUser('admin', 'ADMIN', null);
      await makeUser('rec', 'RECEPTIONIST', branchId);
      const docUserId = await makeUser('doc', 'DOCTOR', branchId);
      await makeUser('lab', 'LAB_TECH', branchId);
      await makeUser('patho', 'PATHOLOGIST', branchId);
      const p1UserId = await makeUser('p1', 'PATIENT', branchId);
      const p2UserId = await makeUser('p2', 'PATIENT', otherBranchId);

      const doc = await client.query<{ id: string }>(
        `INSERT INTO doctors (user_id, branch_id, specialty, room_no, consultation_fee_bdt, avg_consult_min)
         VALUES ($1, $2, 'Medicine', 'T-101', 1000, 15) RETURNING id`,
        [docUserId, branchId]
      );
      doctorId = doc.rows[0].id;

      const p1 = await client.query<{ id: string }>(
        `INSERT INTO patients (user_id, full_name, phone, home_branch_id)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [p1UserId, `Patient One ${runId}`, `019${runId.slice(0, 8)}`.padEnd(11, '1').slice(0, 11), branchId]
      );
      patient1Id = p1.rows[0].id;
      createdPatientIds.push(patient1Id);

      const p2 = await client.query<{ id: string }>(
        `INSERT INTO patients (user_id, full_name, phone, home_branch_id)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [p2UserId, `Patient Two ${runId}`, `018${runId.slice(0, 8)}`.padEnd(11, '2').slice(0, 11), otherBranchId]
      );
      patient2Id = p2.rows[0].id;
      createdPatientIds.push(patient2Id);

      const testRow = await client.query<{ id: string }>(
        `INSERT INTO lab_tests (code, name, department, price_bdt, unit, reference_range)
         VALUES ($1, $2, 'Hematology', 800, 'g/dL', '12-16') RETURNING id`,
        [`TC${runId.slice(0, 5)}`.toUpperCase(), `Test CBC ${runId}`]
      );
      labTestId = testRow.rows[0].id;

      for (let i = 0; i < 4; i++) {
        const hh = String(9 + i).padStart(2, '0');
        const slot = await client.query<{ id: string }>(
          `INSERT INTO appointment_slots (doctor_id, branch_id, slot_date, start_time, end_time, serial_no)
           VALUES ($1, $2, $3::date, $4::time, $5::time, $6) RETURNING id`,
          [doctorId, branchId, testDate, `${hh}:00`, `${hh}:20`, i + 1]
        );
        slotIds.push(slot.rows[0].id);
      }
    });

    adminToken = await loginAs(`admin-${runId}@test.local`, pw);
    receptionToken = await loginAs(`rec-${runId}@test.local`, pw);
    doctorToken = await loginAs(`doc-${runId}@test.local`, pw);
    labTechToken = await loginAs(`lab-${runId}@test.local`, pw);
    pathoToken = await loginAs(`patho-${runId}@test.local`, pw);
    patient1Token = await loginAs(`p1-${runId}@test.local`, pw);
    patient2Token = await loginAs(`p2-${runId}@test.local`, pw);
  });

  afterAll(async () => {
    if (!hasDb) return;
    // Remove synthetic records created by this test run in FK order.
    try {
      await query(`ALTER TABLE payment_transactions DISABLE TRIGGER trg_payment_tx_immutable`);
      await query(`ALTER TABLE audit_logs DISABLE TRIGGER trg_audit_logs_immutable`);

      await query(`DELETE FROM payment_transactions WHERE invoice_id IN (SELECT id FROM invoices WHERE branch_id = ANY($1::uuid[]))`, [[branchId, otherBranchId]]);
      await query(`DELETE FROM invoices WHERE branch_id = ANY($1::uuid[])`, [[branchId, otherBranchId]]);
      await query(`DELETE FROM lab_orders WHERE branch_id = ANY($1::uuid[])`, [[branchId, otherBranchId]]);
      await query(`DELETE FROM appointments WHERE branch_id = ANY($1::uuid[])`, [[branchId, otherBranchId]]);
      await query(`DELETE FROM appointment_slots WHERE branch_id = ANY($1::uuid[])`, [[branchId, otherBranchId]]);
      await query(`DELETE FROM notification_outbox WHERE patient_id = ANY($1::uuid[])`, [createdPatientIds]);
      await query(`DELETE FROM audit_logs WHERE branch_id = ANY($1::uuid[])`, [[branchId, otherBranchId]]);
      await query(`DELETE FROM lab_tests WHERE id = $1`, [labTestId]);
      await query(`DELETE FROM doctors WHERE id = $1`, [doctorId]);
      await query(`DELETE FROM patients WHERE id = ANY($1::uuid[])`, [createdPatientIds]);
      await query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [createdUserIds]);
      await query(`DELETE FROM branches WHERE id = ANY($1::uuid[])`, [[branchId, otherBranchId]]);
    } finally {
      await query(`ALTER TABLE payment_transactions ENABLE TRIGGER trg_payment_tx_immutable`).catch(() => undefined);
      await query(`ALTER TABLE audit_logs ENABLE TRIGGER trg_audit_logs_immutable`).catch(() => undefined);
      await closePool();
    }
  });

  it('prevents double-booking under 10 concurrent requests', async () => {
    const targetSlot = slotIds[0];
    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        request(app)
          .post('/api/appointments')
          .set('Authorization', `Bearer ${patient1Token}`)
          .send({ slotId: targetSlot, reason: 'Concurrency check' })
      )
    );

    const created = results.filter((r) => r.status === 201);
    const conflicts = results.filter((r) => r.status === 409);

    expect(created.length).toBe(1);
    expect(conflicts.length).toBe(9);

    const dbCount = await query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM appointments WHERE slot_id = $1 AND status <> 'CANCELLED'`,
      [targetSlot]
    );
    expect(Number(dbCount.rows[0].cnt)).toBe(1);
  });

  it('rolls back slot update cleanly when booking transaction fails mid-way', async () => {
    const targetSlot = slotIds[1];
    await expect(
      withTx(async (client) => {
        await client.query(`UPDATE appointment_slots SET status = 'BOOKED' WHERE id = $1`, [
          targetSlot,
        ]);
        // Force a constraint error after mutating the slot.
        await client.query(
          `INSERT INTO invoices (patient_id, branch_id, description, subtotal_bdt)
           VALUES ($1, $2, 'Orphan test', 500)`,
          [patient1Id, branchId]
        );
      })
    ).rejects.toThrow();

    const slotRes = await query<{ status: string }>(
      `SELECT status FROM appointment_slots WHERE id = $1`,
      [targetSlot]
    );
    expect(slotRes.rows[0].status).toBe('OPEN');
  });

  it('enforces optimistic locking, state machine, and separation of duties in lab workflow', async () => {
    const createRes = await request(app)
      .post('/api/lab-orders')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ patientId: patient1Id, testId: labTestId, branchId });
    expect(createRes.status).toBe(201);
    const orderId = createRes.body.order.id as string;
    createdOrderIds.push(orderId);

    // Illegal jump ORDERED -> PENDING_REVIEW
    const jumpRes = await request(app)
      .patch(`/api/lab-orders/${orderId}`)
      .set('Authorization', `Bearer ${labTechToken}`)
      .send({ version: 1, status: 'PENDING_REVIEW', resultValue: '13.5' });
    expect(jumpRes.status).toBe(400);

    // Advance ORDERED -> SAMPLE_COLLECTED -> PROCESSING -> PENDING_REVIEW
    const s1 = await request(app)
      .patch(`/api/lab-orders/${orderId}`)
      .set('Authorization', `Bearer ${labTechToken}`)
      .send({ version: 1, status: 'SAMPLE_COLLECTED' });
    expect(s1.status).toBe(200);
    expect(s1.body.labOrder.version).toBe(2);

    // Stale version conflict (optimistic lock)
    const stale = await request(app)
      .patch(`/api/lab-orders/${orderId}`)
      .set('Authorization', `Bearer ${labTechToken}`)
      .send({ version: 1, status: 'PROCESSING' });
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe('VERSION_CONFLICT');
    expect(stale.body.current.version).toBe(2);

    const s2 = await request(app)
      .patch(`/api/lab-orders/${orderId}`)
      .set('Authorization', `Bearer ${labTechToken}`)
      .send({ version: 2, status: 'PROCESSING' });
    expect(s2.status).toBe(200);

    const s3 = await request(app)
      .patch(`/api/lab-orders/${orderId}`)
      .set('Authorization', `Bearer ${labTechToken}`)
      .send({ version: 3, status: 'PENDING_REVIEW', resultValue: '14.2 g/dL' });
    expect(s3.status).toBe(200);

    // Lab tech cannot approve own entry
    const selfApprove = await request(app)
      .post(`/api/lab-orders/${orderId}/approve`)
      .set('Authorization', `Bearer ${labTechToken}`)
      .send({ version: 4 });
    expect(selfApprove.status).toBe(403);

    // Patient cannot read draft result before approval
    const patientDraft = await request(app)
      .get('/api/lab-orders')
      .set('Authorization', `Bearer ${patient1Token}`);
    const draftItem = patientDraft.body.labOrders.find((o: { id: string }) => o.id === orderId);
    expect(draftItem.result_value).toBeNull();

    // Pathologist approves cleanly
    const approved = await request(app)
      .post(`/api/lab-orders/${orderId}/approve`)
      .set('Authorization', `Bearer ${pathoToken}`)
      .send({ version: 4, resultSummary: 'Normal range confirmed.' });
    expect(approved.status).toBe(200);
    expect(approved.body.labOrder.status).toBe('APPROVED');

    // Patient now sees approved result
    const patientApproved = await request(app)
      .get('/api/lab-orders')
      .set('Authorization', `Bearer ${patient1Token}`);
    const approvedItem = patientApproved.body.labOrders.find((o: { id: string }) => o.id === orderId);
    expect(approvedItem.result_value).toBe('14.2 g/dL');
  });

  it('enforces billing ledger math, discount caps, overpayment, and refund guards', async () => {
    const invList = await request(app)
      .get('/api/invoices')
      .set('Authorization', `Bearer ${receptionToken}`);
    expect(invList.status).toBe(200);
    const inv = invList.body.invoices.find(
      (i: { subtotal_bdt: number }) => i.subtotal_bdt === 1000
    );
    expect(inv).toBeDefined();

    // Receptionist >20% discount blocked
    const highDisc = await request(app)
      .patch(`/api/invoices/${inv.id}/discount`)
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({ discountBdt: 300, reason: 'Excess waiver test' });
    expect(highDisc.status).toBe(403);

    // Valid 100 BDT discount (10%)
    const okDisc = await request(app)
      .patch(`/api/invoices/${inv.id}/discount`)
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({ discountBdt: 100, reason: 'Loyalty discount' });
    expect(okDisc.status).toBe(200);
    expect(okDisc.body.invoice.due_bdt).toBe(900);

    // Partial payment 400 -> due 500
    const p1 = await request(app)
      .post(`/api/invoices/${inv.id}/payments`)
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({ amountBdt: 400, method: 'BKASH' });
    expect(p1.status).toBe(201);
    expect(p1.body.invoice.status).toBe('PARTIAL');
    expect(p1.body.invoice.due_bdt).toBe(500);

    // Overpayment blocked
    const over = await request(app)
      .post(`/api/invoices/${inv.id}/payments`)
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({ amountBdt: 600, method: 'CASH' });
    expect(over.status).toBe(400);

    // Over-refund blocked
    const badRefund = await request(app)
      .post(`/api/invoices/${inv.id}/refunds`)
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({ amountBdt: 500, method: 'CASH', note: 'Excess refund test' });
    expect(badRefund.status).toBe(400);

    // Valid refund 100 -> due becomes 600
    const okRefund = await request(app)
      .post(`/api/invoices/${inv.id}/refunds`)
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({ amountBdt: 100, method: 'CASH', note: 'Partial fee adjustment' });
    expect(okRefund.status).toBe(201);
    expect(okRefund.body.invoice.due_bdt).toBe(600);
  });

  it('cascades emergency delay atomically and queues patient alerts', async () => {
    const shift = await request(app)
      .post(`/api/doctors/${doctorId}/emergency-shift`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ mode: 'DELAY', delayMinutes: 45, slotDate: testDate, reason: 'Emergency surgery call' });
    expect(shift.status).toBe(200);
    expect(shift.body.affectedCount).toBeGreaterThanOrEqual(1);

    const notifs = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${patient1Token}`);
    const hasDelay = notifs.body.notifications.some(
      (n: { event_type: string }) => n.event_type === 'SCHEDULE_DELAY'
    );
    expect(hasDelay).toBe(true);
  });

  it('blocks unauthorized access, IDOR, and public PII leaks', async () => {
    const unauth = await request(app).get('/api/patients');
    expect(unauth.status).toBe(401);

    const idor = await request(app)
      .get(`/api/patients/${patient1Id}/summary`)
      .set('Authorization', `Bearer ${patient2Token}`);
    expect(idor.status).toBe(403);

    const patientToStaff = await request(app)
      .get('/api/audit-logs')
      .set('Authorization', `Bearer ${patient1Token}`);
    expect(patientToStaff.status).toBe(403);

    const publicQ = await request(app).get(`/api/queue/public?branchId=${branchId}`);
    expect(publicQ.status).toBe(200);
    const serialized = JSON.stringify(publicQ.body);
    expect(serialized).not.toContain(`Patient One ${runId}`);
    expect(serialized).not.toContain('019');

    const adminKpis = await request(app)
      .get('/api/analytics/summary')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminKpis.status).toBe(200);
  });
});

describe('Smoke sanity', () => {
  it('exports valid express app when env is configured', () => {
    const prevUrl = process.env.DATABASE_URL;
    const prevSecret = process.env.JWT_SECRET;
    process.env.DATABASE_URL = prevUrl || 'postgresql://localhost:5432/smoke_placeholder';
    process.env.JWT_SECRET = prevSecret || 'smoke-test-jwt-secret-min-16';
    try {
      const app = createApp();
      expect(typeof app).toBe('function');
    } finally {
      if (prevUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = prevUrl;
      if (prevSecret === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = prevSecret;
    }
  });
});
