import dotenv from 'dotenv';
import crypto from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { closePool, query, withTx } from '../src/db/pool';

dotenv.config();

const hasDb = Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
const describeDb = hasDb ? describe : describe.skip;

const DEMO_PASSWORD = process.env.SEED_PASSWORD || 'Demo@1234';
const PII_KEYS = new Set([
  'phone',
  'email',
  'patientname',
  'patient_name',
  'patientphone',
  'patient_phone',
  'mrn',
  'patientmrn',
  'patient_mrn',
]);

function collectObjectKeys(value: unknown, out: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const item of value) collectObjectKeys(item, out);
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out.push(k.toLowerCase());
      collectObjectKeys(v, out);
    }
  }
  return out;
}

describeDb('CareBridge acceptance & regression suite (seeded + live PostgreSQL)', () => {
  const runId = crypto.randomBytes(4).toString('hex');
  const testStartedAt = new Date(Date.now() - 2000).toISOString();
  const baseDate = new Date('2028-01-01T00:00:00Z');
  baseDate.setUTCDate(baseDate.getUTCDate() + crypto.randomInt(0, 360));
  const testDate = baseDate.toISOString().slice(0, 10);

  let app: ReturnType<typeof createApp>;

  let doctorToken = '';
  let doctorId = '';
  let doctorUserId = '';
  let doctorBranchId = '';

  let receptionToken = '';
  let receptionUserId = '';

  let patientToken = '';
  let registeredUserId = '';
  let registeredPatientId = '';
  let registeredMrn = '';
  const registeredEmail = `acc-patient-${runId}@test.local`;
  const registeredPhone = `016${crypto.randomInt(10000000, 99999999)}`;
  const registeredName = `Acceptance Patient ${runId}`;

  let panSlotId = '';
  let dhaSlotId = '';
  const createdSlotIds: string[] = [];
  const touchedSlotIds: string[] = [];
  const createdAppointmentIds: string[] = [];
  const createdInvoiceIds: string[] = [];
  const createdPatientIds: string[] = [];
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    app = createApp();

    const docRes = await query<{ id: string; user_id: string; branch_id: string }>(
      `SELECT d.id, d.user_id, d.branch_id
         FROM doctors d
         JOIN users u ON u.id = d.user_id
        WHERE LOWER(u.email) = 'doctor@haspataltech.demo'`
    );
    expect(docRes.rows[0]).toBeDefined();
    doctorId = docRes.rows[0].id;
    doctorUserId = docRes.rows[0].user_id;
    doctorBranchId = docRes.rows[0].branch_id;

    const dhaDocRes = await query<{ id: string; branch_id: string }>(
      `SELECT d.id, d.branch_id
         FROM doctors d
         JOIN users u ON u.id = d.user_id
        WHERE LOWER(u.email) = 'doctor2@haspataltech.demo'`
    );
    expect(dhaDocRes.rows[0]).toBeDefined();

    const recUserRes = await query<{ id: string }>(
      `SELECT id FROM users WHERE LOWER(email) = 'reception@haspataltech.demo'`
    );
    expect(recUserRes.rows[0]).toBeDefined();
    receptionUserId = recUserRes.rows[0].id;

    const slots = await withTx(async (client) => {
      const sPan = await client.query<{ id: string }>(
        `INSERT INTO appointment_slots (doctor_id, branch_id, slot_date, start_time, end_time, serial_no)
         VALUES ($1, $2, $3::date, '09:00'::time, '09:20'::time, 1)
         RETURNING id`,
        [doctorId, doctorBranchId, testDate]
      );
      const sDha = await client.query<{ id: string }>(
        `INSERT INTO appointment_slots (doctor_id, branch_id, slot_date, start_time, end_time, serial_no)
         VALUES ($1, $2, $3::date, '09:00'::time, '09:20'::time, 1)
         RETURNING id`,
        [dhaDocRes.rows[0].id, dhaDocRes.rows[0].branch_id, testDate]
      );
      return { panId: sPan.rows[0].id, dhaId: sDha.rows[0].id };
    });

    panSlotId = slots.panId;
    dhaSlotId = slots.dhaId;
    createdSlotIds.push(panSlotId, dhaSlotId);
  });

  afterAll(async () => {
    if (!hasDb) return;
    try {
      await withTx(async (client) => {
        await client.query(`ALTER TABLE payment_transactions DISABLE TRIGGER trg_payment_tx_immutable`);
        await client.query(`ALTER TABLE audit_logs DISABLE TRIGGER trg_audit_logs_immutable`);
        try {
          if (createdInvoiceIds.length > 0) {
            await client.query(
              `DELETE FROM payment_transactions WHERE invoice_id = ANY($1::uuid[])`,
              [createdInvoiceIds]
            );
          }

          if (createdAppointmentIds.length > 0 || createdPatientIds.length > 0 || createdInvoiceIds.length > 0) {
            await client.query(
              `DELETE FROM invoices
                WHERE id = ANY($1::uuid[])
                   OR appointment_id = ANY($2::uuid[])
                   OR patient_id = ANY($3::uuid[])`,
              [createdInvoiceIds, createdAppointmentIds, createdPatientIds]
            );
          }

          if (createdPatientIds.length > 0) {
            await client.query(`DELETE FROM lab_orders WHERE patient_id = ANY($1::uuid[])`, [createdPatientIds]);
          }

          if (createdAppointmentIds.length > 0 || createdPatientIds.length > 0 || createdSlotIds.length > 0) {
            await client.query(
              `DELETE FROM appointments
                WHERE id = ANY($1::uuid[])
                   OR patient_id = ANY($2::uuid[])
                   OR slot_id = ANY($3::uuid[])`,
              [createdAppointmentIds, createdPatientIds, createdSlotIds]
            );
          }

          if (createdPatientIds.length > 0) {
            await client.query(`DELETE FROM notification_outbox WHERE patient_id = ANY($1::uuid[])`, [
              createdPatientIds,
            ]);
          }

          const entityIds = [
            ...createdUserIds,
            ...createdPatientIds,
            ...createdAppointmentIds,
            ...createdInvoiceIds,
          ];
          const staffUserIds = [doctorUserId, receptionUserId].filter(Boolean);
          await client.query(
            `DELETE FROM audit_logs
              WHERE actor_id = ANY($1::uuid[])
                 OR entity_id = ANY($2::text[])
                 OR (actor_id = ANY($3::uuid[]) AND created_at >= $4::timestamptz)`,
            [createdUserIds, entityIds, staffUserIds, testStartedAt]
          );

          if (createdPatientIds.length > 0) {
            await client.query(`DELETE FROM patients WHERE id = ANY($1::uuid[])`, [createdPatientIds]);
          }

          if (createdUserIds.length > 0) {
            await client.query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [createdUserIds]);
          }

          if (touchedSlotIds.length > 0) {
            await client.query(
              `UPDATE appointment_slots SET status = 'OPEN', version = version + 1 WHERE id = ANY($1::uuid[])`,
              [touchedSlotIds]
            );
          }

          if (createdSlotIds.length > 0) {
            await client.query(`DELETE FROM appointment_slots WHERE id = ANY($1::uuid[])`, [createdSlotIds]);
          }
        } finally {
          await client.query(`ALTER TABLE payment_transactions ENABLE TRIGGER trg_payment_tx_immutable`);
          await client.query(`ALTER TABLE audit_logs ENABLE TRIGGER trg_audit_logs_immutable`);
        }
      });
    } finally {
      await closePool();
    }
  });

  it('logs in seeded doctor and resolves /api/auth/me', async () => {
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'doctor@haspataltech.demo', password: DEMO_PASSWORD });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.role).toBe('DOCTOR');
    expect(loginRes.body.user.doctorId).toBe(doctorId);
    expect(typeof loginRes.body.token).toBe('string');
    expect(loginRes.body.token.length).toBeGreaterThan(10);

    const setCookie = loginRes.headers['set-cookie'];
    expect(Array.isArray(setCookie) && setCookie.some((c: string) => c.startsWith('cb_token='))).toBe(true);

    doctorToken = loginRes.body.token as string;

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${doctorToken}`);

    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('doctor@haspataltech.demo');
    expect(meRes.body.user.role).toBe('DOCTOR');
    expect(meRes.body.user.doctorId).toBe(doctorId);
  });

  it('registers a new patient with a global MRN and enforces 401/403 RBAC', async () => {
    const regRes = await request(app).post('/api/auth/register').send({
      fullName: registeredName,
      email: registeredEmail,
      password: 'AcceptPass@123',
      phone: registeredPhone,
      ageYears: 29,
      gender: 'FEMALE',
      bloodGroup: 'O+',
    });

    expect(regRes.status).toBe(201);
    expect(regRes.body.user.role).toBe('PATIENT');
    expect(regRes.body.user.patientId).toBeTruthy();
    expect(regRes.body.user.mrn).toMatch(/^CB-\d{4}-\d{4,}$/);
    expect(typeof regRes.body.token).toBe('string');

    patientToken = regRes.body.token as string;
    registeredUserId = regRes.body.user.id as string;
    registeredPatientId = regRes.body.user.patientId as string;
    registeredMrn = regRes.body.user.mrn as string;
    createdUserIds.push(registeredUserId);
    createdPatientIds.push(registeredPatientId);

    // Verify persistence in PostgreSQL and via /api/auth/me
    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.mrn).toBe(registeredMrn);
    expect(meRes.body.user.patientId).toBe(registeredPatientId);

    const dbPatient = await query<{ id: string; mrn: string; home_branch_id: string | null }>(
      `SELECT id, mrn, home_branch_id FROM patients WHERE id = $1`,
      [registeredPatientId]
    );
    expect(dbPatient.rows[0]?.mrn).toBe(registeredMrn);
    expect(dbPatient.rows[0]?.home_branch_id).toBeNull();

    // Unauthenticated protected routes must return 401
    for (const path of ['/api/auth/me', '/api/patients', '/api/appointments', '/api/analytics/summary', '/api/audit-logs']) {
      const unauthRes = await request(app).get(path);
      expect(unauthRes.status).toBe(401);
    }

    // Patient role blocked from staff/admin routes (403)
    for (const path of ['/api/analytics/summary', '/api/audit-logs', '/api/patients']) {
      const forbiddenRes = await request(app)
        .get(path)
        .set('Authorization', `Bearer ${patientToken}`);
      expect(forbiddenRes.status).toBe(403);
    }

    // Panthapath receptionist cannot book a Dhanmondi slot (403 cross-branch violation)
    const recLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'reception@haspataltech.demo', password: DEMO_PASSWORD });
    expect(recLogin.status).toBe(200);
    receptionToken = recLogin.body.token as string;

    const crossBranchRes = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({ slotId: dhaSlotId, patientId: registeredPatientId, reason: 'Cross-branch check' });
    expect(crossBranchRes.status).toBe(403);
  });

  it('allows SKIPPED -> IN_CONSULT transition and records vitals', async () => {
    const bookRes = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ slotId: panSlotId, reason: 'Acceptance flow check' });

    expect(bookRes.status).toBe(201);
    const apptId = bookRes.body.appointment.id as string;
    const invoiceId = bookRes.body.invoice.id as string;
    touchedSlotIds.push(panSlotId);
    createdAppointmentIds.push(apptId);
    createdInvoiceIds.push(invoiceId);

    const skipRes = await request(app)
      .patch(`/api/appointments/${apptId}/status`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ status: 'SKIPPED', reason: 'Patient stepped out briefly' });
    expect(skipRes.status).toBe(200);
    expect(skipRes.body.appointment.status).toBe('SKIPPED');

    const callInRes = await request(app)
      .patch(`/api/appointments/${apptId}/status`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ status: 'IN_CONSULT' });
    expect(callInRes.status).toBe(200);
    expect(callInRes.body.appointment.status).toBe('IN_CONSULT');

    const vitalsRes = await request(app)
      .patch(`/api/appointments/${apptId}/vitals`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ bpReading: '120/80', pulseBpm: 76, weightKg: 64.5, tempF: 98.6 });
    expect(vitalsRes.status).toBe(200);
    expect(vitalsRes.body.appointment.bp_reading).toBe('120/80');
    expect(vitalsRes.body.appointment.pulse_bpm).toBe(76);
    expect(Number(vitalsRes.body.appointment.weight_kg)).toBe(64.5);
    expect(Number(vitalsRes.body.appointment.temp_f)).toBe(98.6);
  });

  it('serves public catalog and queue endpoints without auth or patient PII', async () => {
    const healthRes = await request(app).get('/api/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.status).toBe('ok');
    expect(healthRes.body.database).toBe('connected');

    const branchesRes = await request(app).get('/api/branches');
    expect(branchesRes.status).toBe(200);
    expect(Array.isArray(branchesRes.body.branches)).toBe(true);
    expect(branchesRes.body.branches.length).toBeGreaterThanOrEqual(3);

    const noPiiEndpoints = [
      { path: '/api/doctors', listKey: 'doctors' },
      { path: '/api/slots', listKey: 'slots' },
      { path: '/api/queue/public', listKey: 'doctors' },
    ];

    for (const ep of noPiiEndpoints) {
      const res = await request(app).get(ep.path);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body[ep.listKey])).toBe(true);

      const keys = collectObjectKeys(res.body);
      for (const piiKey of PII_KEYS) {
        expect(keys).not.toContain(piiKey);
      }

      const raw = JSON.stringify(res.body);
      for (const leak of [
        registeredName,
        registeredEmail,
        registeredPhone,
        registeredMrn,
        'Tariqul Karim',
        'Maliha Sultana',
        'Rafiqul Ahmed',
        'Sumaiya Yasmin',
        '01711000',
        'CB-',
      ]) {
        expect(raw).not.toContain(leak);
      }
    }
  });
});
