import bcrypt from 'bcryptjs';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { query, withTx } from '../db/pool';
import { writeAudit } from '../lib/audit';
import { extractRequestMeta } from '../lib/request-meta';
import {
  clearAuthCookie,
  normalizeBdPhone,
  requireAuth,
  setAuthCookie,
  signAuthToken,
  UserRole,
} from '../middleware/auth';
import { AppError, asyncHandler } from '../middleware/errors';

export const authRouter = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please wait a few minutes.', code: 'RATE_LIMITED' },
});

const loginSchema = z.object({
  email: z.string().trim().email().transform((s) => s.toLowerCase()),
  password: z.string().min(1),
});

const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().transform((s) => s.toLowerCase()),
  password: z.string().min(8).max(100),
  phone: z.string().trim().min(10).max(20),
  ageYears: z.coerce.number().int().min(0).max(130).optional(),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']).optional(),
  bloodGroup: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']).optional(),
  allergies: z.string().trim().max(250).optional(),
  homeBranchId: z.string().uuid().optional(),
});

interface LoginRow {
  id: string;
  email: string;
  password_hash: string;
  full_name: string;
  role: UserRole;
  branch_id: string | null;
  active: boolean;
  patient_id: string | null;
  mrn: string | null;
  doctor_id: string | null;
}

authRouter.post(
  '/login',
  loginLimiter,
  asyncHandler(async (req, res) => {
    const body = loginSchema.parse(req.body);
    const { rows } = await query<LoginRow>(
      `SELECT u.id, u.email, u.password_hash, u.full_name, u.role, u.branch_id, u.active,
              p.id AS patient_id, p.mrn, d.id AS doctor_id
         FROM users u
         LEFT JOIN patients p ON p.user_id = u.id
         LEFT JOIN doctors d ON d.user_id = u.id
        WHERE LOWER(u.email) = $1`,
      [body.email]
    );

    const user = rows[0];
    if (!user || !user.active) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const valid = await bcrypt.compare(body.password, user.password_hash);
    if (!valid) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const token = signAuthToken(user.id, user.role);
    setAuthCookie(res, token);

    const meta = extractRequestMeta(req);
    await withTx(async (client) => {
      await writeAudit(client, {
        actor: { id: user.id, role: user.role },
        branchId: user.branch_id,
        entityType: 'auth_session',
        entityId: user.id,
        action: 'LOGIN_SUCCESS',
        after: { role: user.role, email: user.email },
        meta,
      });
    });

    res.json({
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        role: user.role,
        branchId: user.branch_id,
        patientId: user.patient_id,
        mrn: user.mrn,
        doctorId: user.doctor_id,
      },
      token,
    });
  })
);

authRouter.post(
  '/register',
  loginLimiter,
  asyncHandler(async (req, res) => {
    const body = registerSchema.parse(req.body);
    const phone = normalizeBdPhone(body.phone);
    if (phone.length < 10 || phone.length > 15) {
      throw new AppError(400, 'INVALID_PHONE', 'Enter a valid phone number');
    }

    const passwordHash = await bcrypt.hash(body.password, 10);

    const created = await withTx(async (client) => {
      const existingEmail = await client.query('SELECT id FROM users WHERE LOWER(email) = $1', [
        body.email,
      ]);
      if (existingEmail.rowCount) {
        throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
      }

      const existingPhone = await client.query(
        'SELECT id, user_id, mrn FROM patients WHERE phone = $1',
        [phone]
      );
      if (existingPhone.rows[0]?.user_id) {
        throw new AppError(409, 'PHONE_EXISTS', 'A patient account with this phone already exists');
      }

      const userRes = await client.query<{ id: string }>(
        `INSERT INTO users (email, password_hash, full_name, role, branch_id)
         VALUES ($1, $2, $3, 'PATIENT', $4)
         RETURNING id`,
        [body.email, passwordHash, body.fullName, body.homeBranchId ?? null]
      );
      const userId = userRes.rows[0].id;

      let patientId: string;
      let mrn: string;
      if (existingPhone.rows[0]) {
        // Link walk-in patient record across branches rather than creating a duplicate MRN.
        const linked = await client.query<{ id: string; mrn: string }>(
          `UPDATE patients SET user_id = $1, full_name = $2 WHERE id = $3 RETURNING id, mrn`,
          [userId, body.fullName, existingPhone.rows[0].id]
        );
        patientId = linked.rows[0].id;
        mrn = linked.rows[0].mrn;
      } else {
        const patientRes = await client.query<{ id: string; mrn: string }>(
          `INSERT INTO patients (user_id, full_name, phone, age_years, gender, blood_group, allergies, home_branch_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           RETURNING id, mrn`,
          [
            userId,
            body.fullName,
            phone,
            body.ageYears ?? null,
            body.gender ?? null,
            body.bloodGroup ?? null,
            body.allergies ?? null,
            body.homeBranchId ?? null,
          ]
        );
        patientId = patientRes.rows[0].id;
        mrn = patientRes.rows[0].mrn;
      }

      await writeAudit(client, {
        actor: { id: userId, role: 'PATIENT' },
        branchId: body.homeBranchId ?? null,
        entityType: 'patient',
        entityId: patientId,
        action: existingPhone.rows[0] ? 'PATIENT_PORTAL_LINKED' : 'PATIENT_REGISTERED',
        after: { mrn, fullName: body.fullName, phone },
        meta: extractRequestMeta(req),
      });

      return { userId, patientId, mrn };
    });

    const token = signAuthToken(created.userId, 'PATIENT');
    setAuthCookie(res, token);

    res.status(201).json({
      user: {
        id: created.userId,
        email: body.email,
        fullName: body.fullName,
        role: 'PATIENT' as UserRole,
        branchId: body.homeBranchId ?? null,
        patientId: created.patientId,
        mrn: created.mrn,
        doctorId: null,
      },
      token,
    });
  })
);

authRouter.post('/logout', (_req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    let mrn: string | null = null;
    if (user.patientId) {
      const { rows } = await query<{ mrn: string }>('SELECT mrn FROM patients WHERE id = $1', [
        user.patientId,
      ]);
      mrn = rows[0]?.mrn ?? null;
    }
    res.json({ user: { ...user, mrn } });
  })
);
