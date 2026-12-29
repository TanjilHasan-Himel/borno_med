import bcrypt from 'bcryptjs';
import { addDaysDhakaIso, todayDhakaIso } from '../lib/date';
import { closePool, withTx } from './pool';

const DEMO_PASSWORD = process.env.SEED_PASSWORD || 'Demo@1234';

async function seed(): Promise<void> {
  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const todayStr = todayDhakaIso();
  const tomorrowStr = addDaysDhakaIso(1);

  await withTx(async (client) => {
    // 1. Branches
    const branchDefs = [
      {
        code: 'PAN',
        name: 'Panthapath Center',
        address: '14th Floor, Panthapath Signal, Dhaka 1205',
        phone: '02-55011220',
      },
      {
        code: 'DHA',
        name: 'Dhanmondi Clinic',
        address: 'Road 27, Dhanmondi, Dhaka 1209',
        phone: '02-55011221',
      },
      {
        code: 'UTT',
        name: 'Uttara Diagnostics',
        address: 'Sector 7, Jashimuddin Ave, Uttara, Dhaka 1230',
        phone: '02-55011222',
      },
    ];

    const branchIds: Record<string, string> = {};
    for (const b of branchDefs) {
      const { rows } = await client.query<{ id: string }>(
        `INSERT INTO branches (code, name, address, phone)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [b.code, b.name, b.address, b.phone]
      );
      branchIds[b.code] = rows[0].id;
    }

    // 2. Demo Users (100% fictional identities)
    const userDefs = [
      { email: 'admin@haspataltech.demo', name: 'Nusrat Jahan', role: 'ADMIN', branch: null },
      { email: 'reception@haspataltech.demo', name: 'Rakibul Islam', role: 'RECEPTIONIST', branch: branchIds.PAN },
      { email: 'doctor@haspataltech.demo', name: 'Dr. Farhana Rahman', role: 'DOCTOR', branch: branchIds.PAN },
      { email: 'doctor2@haspataltech.demo', name: 'Dr. Mahmudul Hasan', role: 'DOCTOR', branch: branchIds.DHA },
      { email: 'doctor3@haspataltech.demo', name: 'Dr. Tasnim Chowdhury', role: 'DOCTOR', branch: branchIds.UTT },
      { email: 'doctor4@haspataltech.demo', name: 'Dr. Kamrul Alam', role: 'DOCTOR', branch: branchIds.PAN },
      { email: 'doctor5@haspataltech.demo', name: 'Dr. Ashraful Karim', role: 'DOCTOR', branch: branchIds.PAN },
      { email: 'lab@haspataltech.demo', name: 'Sajid Hossain', role: 'LAB_TECH', branch: branchIds.PAN },
      { email: 'pathologist@haspataltech.demo', name: 'Dr. Shireen Akter', role: 'PATHOLOGIST', branch: branchIds.PAN },
      { email: 'patient@haspataltech.demo', name: 'Tariqul Karim', role: 'PATIENT', branch: branchIds.PAN },
      { email: 'patient2@haspataltech.demo', name: 'Maliha Sultana', role: 'PATIENT', branch: branchIds.DHA },
    ];

    const userIds: Record<string, string> = {};
    for (const u of userDefs) {
      const { rows } = await client.query<{ id: string }>(
        `INSERT INTO users (email, password_hash, full_name, role, branch_id)
         VALUES ($1, $2, $3, $4::user_role, $5)
         ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name, password_hash = EXCLUDED.password_hash
         RETURNING id`,
        [u.email, hash, u.name, u.role, u.branch]
      );
      userIds[u.email] = rows[0].id;
    }

    // 3. Doctors
    const doctorDefs = [
      { email: 'doctor@haspataltech.demo', branch: branchIds.PAN, specialty: 'Internal Medicine', qual: 'MBBS, FCPS (Medicine)', bio: 'Senior internal medicine specialist handling chronic hypertension, diabetes, and acute fever follow-ups.', room: 'Room 204', fee: 1200, avg: 12 },
      { email: 'doctor4@haspataltech.demo', branch: branchIds.PAN, specialty: 'Cardiology', qual: 'MBBS, MD (Cardiology)', bio: 'Non-invasive cardiology consultant specializing in ECG evaluation and preventive lipid care.', room: 'Room 302', fee: 1500, avg: 15 },
      { email: 'doctor2@haspataltech.demo', branch: branchIds.DHA, specialty: 'Pediatrics', qual: 'MBBS, DCH, FCPS', bio: 'Child health and vaccination specialist at Dhanmondi Clinic.', room: 'Room 108', fee: 1000, avg: 10 },
      { email: 'doctor3@haspataltech.demo', branch: branchIds.UTT, specialty: 'Neurology', qual: 'MBBS, MD (Neurology)', bio: 'Consultant neurologist managing migraine, stroke follow-up, and neuroimaging diagnostics.', room: 'Room 401', fee: 1600, avg: 18 },
      { email: 'doctor5@haspataltech.demo', branch: branchIds.PAN, specialty: 'Neurosurgeon', qual: 'MBBS, MS (Neurosurgery)', bio: 'Specialist neurosurgeon for spine, cranial trauma, and neuro-diagnostic evaluations.', room: 'Room 405', fee: 1800, avg: 20 },
    ];

    const doctorIds: Record<string, string> = {};
    for (const d of doctorDefs) {
      const { rows } = await client.query<{ id: string }>(
        `INSERT INTO doctors (user_id, branch_id, specialty, qualifications, bio, room_no, consultation_fee_bdt, avg_consult_min)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (user_id) DO UPDATE SET room_no = EXCLUDED.room_no, qualifications = EXCLUDED.qualifications, bio = EXCLUDED.bio
         RETURNING id`,
        [userIds[d.email], d.branch, d.specialty, d.qual, d.bio, d.room, d.fee, d.avg]
      );
      doctorIds[d.email] = rows[0].id;
    }

    // 4. Global Patients
    const patientDefs = [
      { email: 'patient@haspataltech.demo', name: 'Tariqul Karim', phone: '01711000101', age: 34, gender: 'MALE', blood: 'B+', bp: '122/78', pulse: 74, weight: 71.5, allergies: 'None known', branch: branchIds.PAN },
      { email: 'patient2@haspataltech.demo', name: 'Maliha Sultana', phone: '01711000102', age: 28, gender: 'FEMALE', blood: 'O+', bp: '116/74', pulse: 72, weight: 58.0, allergies: 'Penicillin', branch: branchIds.DHA },
      { email: null, name: 'Rafiqul Ahmed', phone: '01711000103', age: 52, gender: 'MALE', blood: 'A+', bp: '138/88', pulse: 82, weight: 78.2, allergies: 'None known', branch: branchIds.PAN },
      { email: null, name: 'Sumaiya Yasmin', phone: '01711000104', age: 41, gender: 'FEMALE', blood: 'AB+', bp: '128/82', pulse: 78, weight: 63.4, allergies: 'Sulfa drugs', branch: branchIds.UTT },
      { email: null, name: 'Imran Chowdhury', phone: '01711000105', age: 46, gender: 'MALE', blood: 'O-', bp: '124/80', pulse: 76, weight: 74.0, allergies: 'None known', branch: branchIds.PAN },
    ];

    const patientIds: string[] = [];
    for (const p of patientDefs) {
      const { rows } = await client.query<{ id: string }>(
        `INSERT INTO patients (user_id, full_name, phone, age_years, gender, blood_group, last_bp, last_pulse_bpm, last_weight_kg, allergies, home_branch_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         ON CONFLICT (phone) DO UPDATE SET full_name = EXCLUDED.full_name, age_years = EXCLUDED.age_years, last_bp = EXCLUDED.last_bp
         RETURNING id`,
        [p.email ? userIds[p.email] : null, p.name, p.phone, p.age, p.gender, p.blood, p.bp, p.pulse, p.weight, p.allergies, p.branch]
      );
      patientIds.push(rows[0].id);
    }

    // 5. Lab Test Catalog (with department room routing)
    const testDefs = [
      { code: 'CBC', name: 'Complete Blood Count', dept: 'Hematology', room: 'Sample Booth 1 (Blood)', price: 650, unit: '10^9/L', ref: 'WBC 4.0–11.0' },
      { code: 'HBA1C', name: 'HbA1c (Glycated Hemoglobin)', dept: 'Biochemistry', room: 'Sample Booth 1 (Blood)', price: 1100, unit: '%', ref: '4.0–5.6%' },
      { code: 'LIPID', name: 'Lipid Profile (Fasting)', dept: 'Biochemistry', room: 'Sample Booth 2 (Fasting)', price: 1350, unit: 'mg/dL', ref: 'Total < 200' },
      { code: 'TSH', name: 'Thyroid Stimulating Hormone', dept: 'Endocrinology', room: 'Sample Booth 1 (Blood)', price: 950, unit: 'mIU/L', ref: '0.4–4.0' },
      { code: 'ECG', name: '12-Lead Resting ECG', dept: 'Cardiology', room: 'ECG Room 108', price: 500, unit: 'bpm', ref: 'Sinus 60–100' },
      { code: 'DENGUE', name: 'Dengue NS1 Antigen', dept: 'Microbiology', room: 'Sample Booth 1 (Blood)', price: 850, unit: 'index', ref: 'Negative (< 0.9)' },
      { code: 'XRAY', name: 'Chest X-Ray (PA View)', dept: 'Imaging', room: 'X-Ray Room 105', price: 750, unit: 'film', ref: 'Clear lung fields' },
    ];

    const testIds: Record<string, string> = {};
    for (const t of testDefs) {
      const { rows } = await client.query<{ id: string }>(
        `INSERT INTO lab_tests (code, name, department, room_label, price_bdt, unit, reference_range)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (code) DO UPDATE SET price_bdt = EXCLUDED.price_bdt, room_label = EXCLUDED.room_label
         RETURNING id`,
        [t.code, t.name, t.dept, t.room, t.price, t.unit, t.ref]
      );
      testIds[t.code] = rows[0].id;
    }

    // 6. Slots for today and tomorrow (8 slots per doctor per day)
    const times = [
      ['09:00', '09:20'],
      ['09:20', '09:40'],
      ['09:40', '10:00'],
      ['10:00', '10:20'],
      ['10:20', '10:40'],
      ['10:40', '11:00'],
      ['11:00', '11:20'],
      ['11:20', '11:40'],
    ];

    for (const d of doctorDefs) {
      const docId = doctorIds[d.email];
      for (const dateStr of [todayStr, tomorrowStr]) {
        for (let i = 0; i < times.length; i++) {
          await client.query(
            `INSERT INTO appointment_slots (doctor_id, branch_id, slot_date, start_time, end_time, serial_no)
             VALUES ($1, $2, $3::date, $4::time, $5::time, $6)
             ON CONFLICT (doctor_id, slot_date, start_time) DO NOTHING`,
            [docId, d.branch, dateStr, times[i][0], times[i][1], i + 1]
          );
        }
      }
    }

    // 7. Seed sample live queue & lab data only if appointments table is empty (idempotent)
    const apptCount = await client.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM appointments');
    if (Number(apptCount.rows[0].cnt) === 0) {
      const farhanaId = doctorIds['doctor@haspataltech.demo'];
      const slotRows = await client.query<{ id: string; serial_no: number }>(
        `SELECT id, serial_no FROM appointment_slots
          WHERE doctor_id = $1 AND slot_date = $2::date
          ORDER BY serial_no ASC
          LIMIT 4`,
        [farhanaId, todayStr]
      );

      const seedStates: Array<{ pIdx: number; status: string; visitType: string; bp: string; pulse: number; weight: number; temp: number; paid: number; reason: string }> = [
        { pIdx: 2, status: 'COMPLETED', visitType: 'FOLLOW_UP', bp: '138/88', pulse: 82, weight: 78.2, temp: 98.8, paid: 1200, reason: 'Persistent fever follow-up' },
        { pIdx: 3, status: 'IN_CONSULT', visitType: 'FOLLOW_UP', bp: '128/82', pulse: 78, weight: 63.4, temp: 98.4, paid: 600, reason: 'Hypertension review' },
        { pIdx: 0, status: 'WAITING', visitType: 'NEW', bp: '122/78', pulse: 74, weight: 71.5, temp: 99.1, paid: 0, reason: 'Seasonal cough and fatigue' },
        { pIdx: 1, status: 'BOOKED', visitType: 'NEW', bp: '116/74', pulse: 72, weight: 58.0, temp: 98.2, paid: 1200, reason: 'Annual general checkup' },
      ];

      for (let i = 0; i < Math.min(slotRows.rows.length, seedStates.length); i++) {
        const s = slotRows.rows[i];
        const cfg = seedStates[i];
        await client.query(`UPDATE appointment_slots SET status = 'BOOKED' WHERE id = $1`, [s.id]);
        const appt = await client.query<{ id: string }>(
          `INSERT INTO appointments
             (slot_id, patient_id, doctor_id, branch_id, serial_no, status, visit_type, bp_reading, pulse_bpm, weight_kg, temp_f, reason, started_at, completed_at)
           VALUES ($1, $2, $3, $4, $5, $6::appointment_status, $7::visit_type_enum, $8, $9, $10, $11, $12,
                   CASE WHEN $6 IN ('IN_CONSULT', 'COMPLETED') THEN NOW() - INTERVAL '12 minutes' ELSE NULL END,
                   CASE WHEN $6 = 'COMPLETED' THEN NOW() - INTERVAL '2 minutes' ELSE NULL END)
           RETURNING id`,
          [s.id, patientIds[cfg.pIdx], farhanaId, branchIds.PAN, s.serial_no, cfg.status, cfg.visitType, cfg.bp, cfg.pulse, cfg.weight, cfg.temp, cfg.reason]
        );
        const inv = await client.query<{ id: string }>(
          `INSERT INTO invoices (patient_id, branch_id, appointment_id, description, subtotal_bdt, status)
           VALUES ($1, $2, $3, $4, 1200, $5::invoice_status)
           RETURNING id`,
          [
            patientIds[cfg.pIdx],
            branchIds.PAN,
            appt.rows[0].id,
            `Consultation: Dr. Farhana Rahman (${todayStr})`,
            cfg.paid === 1200 ? 'PAID' : cfg.paid > 0 ? 'PARTIAL' : 'UNPAID',
          ]
        );
        if (cfg.paid > 0) {
          await client.query(
            `INSERT INTO payment_transactions (invoice_id, type, amount_bdt, method, recorded_by, note)
             VALUES ($1, 'PAYMENT', $2, 'BKASH', $3, 'Initial seed payment')`,
            [inv.rows[0].id, cfg.paid, userIds['reception@haspataltech.demo']]
          );
        }
      }

      // Seed 3 lab orders across workflow states
      const labTechId = userIds['lab@haspataltech.demo'];
      const pathoId = userIds['pathologist@haspataltech.demo'];
      const docUserId = userIds['doctor@haspataltech.demo'];
      const docProfileId = doctorIds['doctor@haspataltech.demo'];

      const order1 = await client.query<{ id: string }>(
        `INSERT INTO lab_orders (patient_id, branch_id, ordered_by, doctor_id, test_id, status, sample_code, result_value, result_summary, last_edited_by, reviewed_by, approved_at, version)
         VALUES ($1, $2, $3, $4, $5, 'APPROVED', 'SMP-101A', '5.3%', 'Within normal glycemic control range.', $6, $7, NOW() - INTERVAL '2 hours', 4)
         RETURNING id`,
        [patientIds[0], branchIds.PAN, docUserId, docProfileId, testIds.HBA1C, labTechId, pathoId]
      );
      const invOrder1 = await client.query<{ id: string }>(
        `INSERT INTO invoices (patient_id, branch_id, lab_order_id, description, subtotal_bdt, status)
         VALUES ($1, $2, $3, 'Lab Test: HbA1c (Glycated Hemoglobin)', 1100, 'PAID')
         RETURNING id`,
        [patientIds[0], branchIds.PAN, order1.rows[0].id]
      );
      await client.query(
        `INSERT INTO payment_transactions (invoice_id, type, amount_bdt, method, recorded_by, note)
         VALUES ($1, 'PAYMENT', 1100, 'CASH', $2, 'Initial seed payment')`,
        [invOrder1.rows[0].id, userIds['reception@haspataltech.demo']]
      );

      const order2 = await client.query<{ id: string }>(
        `INSERT INTO lab_orders (patient_id, branch_id, ordered_by, doctor_id, test_id, status, sample_code, result_value, result_summary, last_edited_by, version)
         VALUES ($1, $2, $3, $4, $5, 'PENDING_REVIEW', 'SMP-204B', 'WBC 12.4 × 10^9/L', 'Mildly elevated WBC; pathologist review requested.', $6, 3)
         RETURNING id`,
        [patientIds[2], branchIds.PAN, docUserId, docProfileId, testIds.CBC, labTechId]
      );
      await client.query(
        `INSERT INTO invoices (patient_id, branch_id, lab_order_id, description, subtotal_bdt, status)
         VALUES ($1, $2, $3, 'Lab Test: Complete Blood Count', 650, 'UNPAID')`,
        [patientIds[2], branchIds.PAN, order2.rows[0].id]
      );

      const order3 = await client.query<{ id: string }>(
        `INSERT INTO lab_orders (patient_id, branch_id, ordered_by, doctor_id, test_id, status, sample_code, last_edited_by, version)
         VALUES ($1, $2, $3, $4, $5, 'PROCESSING', 'SMP-309C', $6, 2)
         RETURNING id`,
        [patientIds[1], branchIds.PAN, docUserId, docProfileId, testIds.LIPID, labTechId]
      );
      await client.query(
        `INSERT INTO invoices (patient_id, branch_id, lab_order_id, description, subtotal_bdt, status)
         VALUES ($1, $2, $3, 'Lab Test: Lipid Profile (Fasting)', 1350, 'UNPAID')`,
        [patientIds[1], branchIds.PAN, order3.rows[0].id]
      );

      await client.query(
        `INSERT INTO notification_outbox (patient_id, channel, event_type, title, body, status, attempts, sent_at)
         VALUES ($1, 'IN_APP', 'REPORT_READY', 'Lab report ready: HbA1c', 'Your approved HbA1c report is ready to view in your portal.', 'SENT', 1, NOW() - INTERVAL '2 hours')`,
        [patientIds[0]]
      );

      await client.query(
        `INSERT INTO audit_logs (actor_id, actor_role, branch_id, entity_type, entity_id, action, reason, after_json)
         VALUES ($1, 'PATHOLOGIST', $2, 'lab_order', $3, 'LAB_REPORT_APPROVED', 'Seed verified sample', '{"status":"APPROVED"}'::jsonb)`,
        [pathoId, branchIds.PAN, order1.rows[0].id]
      );
    }
  });

  console.log('Seed completed cleanly.');
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });
