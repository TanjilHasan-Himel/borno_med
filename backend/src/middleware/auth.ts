import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { getEnv } from '../config/env';
import { query } from '../db/pool';
import { AppError } from './errors';

export type UserRole =
  | 'PATIENT'
  | 'RECEPTIONIST'
  | 'DOCTOR'
  | 'LAB_TECH'
  | 'PATHOLOGIST'
  | 'ADMIN';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  branchId: string | null;
  patientId: string | null;
  doctorId: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export const AUTH_COOKIE = 'cb_token';

interface TokenPayload {
  sub: string;
  role: UserRole;
}

export function signAuthToken(userId: string, role: UserRole): string {
  const env = getEnv();
  return jwt.sign({ sub: userId, role }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '12h',
  });
}

export function setAuthCookie(res: Response, token: string): void {
  const isProd = getEnv().NODE_ENV === 'production';
  res.cookie(AUTH_COOKIE, token, {
    httpOnly: true,
    sameSite: isProd ? 'lax' : 'lax',
    secure: isProd,
    maxAge: 12 * 60 * 60 * 1000,
    path: '/',
  });
}

export function clearAuthCookie(res: Response): void {
  res.clearCookie(AUTH_COOKIE, { path: '/' });
}

function extractToken(req: Request): string | null {
  const cookieToken = req.cookies?.[AUTH_COOKIE];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    return bearer.length > 0 ? bearer : null;
  }
  return null;
}

interface DbUserRow {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  branch_id: string | null;
  active: boolean;
  patient_id: string | null;
  doctor_id: string | null;
}

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractToken(req);
    if (!token) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
    }

    let decoded: TokenPayload;
    try {
      decoded = jwt.verify(token, getEnv().JWT_SECRET, {
        algorithms: ['HS256'],
      }) as TokenPayload;
    } catch {
      throw new AppError(401, 'UNAUTHORIZED', 'Invalid or expired session');
    }

    const { rows } = await query<DbUserRow>(
      `SELECT u.id, u.email, u.full_name, u.role, u.branch_id, u.active,
              p.id AS patient_id, d.id AS doctor_id
         FROM users u
         LEFT JOIN patients p ON p.user_id = u.id
         LEFT JOIN doctors d ON d.user_id = u.id
        WHERE u.id = $1`,
      [decoded.sub]
    );

    const row = rows[0];
    if (!row || !row.active) {
      throw new AppError(401, 'UNAUTHORIZED', 'Account is inactive or missing');
    }

    req.user = {
      id: row.id,
      email: row.email,
      fullName: row.full_name,
      role: row.role,
      branchId: row.branch_id,
      patientId: row.patient_id,
      doctorId: row.doctor_id,
    };
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...allowed: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
      return;
    }
    if (!allowed.includes(req.user.role)) {
      next(new AppError(403, 'FORBIDDEN', 'You do not have permission for this action'));
      return;
    }
    next();
  };
}

export function normalizeBdPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('880') && digits.length === 13) {
    return '0' + digits.slice(3);
  }
  return digits;
}

export function assertCanAccessPatient(user: AuthUser, patientId: string): void {
  if (user.role === 'PATIENT' && user.patientId !== patientId) {
    throw new AppError(403, 'FORBIDDEN', 'You can only access your own records');
  }
}

export function assertBranchAccess(user: AuthUser, targetBranchId: string): void {
  if (user.role === 'ADMIN' || user.role === 'PATIENT') return;
  if (user.branchId && user.branchId !== targetBranchId) {
    throw new AppError(403, 'FORBIDDEN', 'Record belongs to another branch');
  }
}
