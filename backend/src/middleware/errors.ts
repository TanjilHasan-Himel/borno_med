import { NextFunction, Request, RequestHandler, Response } from 'express';
import { ZodError } from 'zod';

export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly extra?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

interface PgError {
  code?: string;
  constraint?: string;
  detail?: string;
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.status).json({
      error: err.message,
      code: err.code,
      ...(err.extra ?? {}),
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Validation failed',
      code: 'VALIDATION_ERROR',
      details: err.issues.map((i) => ({
        path: i.path.join('.'),
        message: i.message,
      })),
    });
    return;
  }

  const pgErr = err as PgError;
  if (pgErr?.code === '23505') {
    const message =
      pgErr.constraint === 'ux_appointments_active_slot'
        ? 'This appointment slot was just booked by another user. Please pick another slot.'
        : 'A record with the same unique value already exists.';
    res.status(409).json({
      error: message,
      code: 'CONFLICT',
    });
    return;
  }

  if (pgErr?.code === '23514') {
    res.status(400).json({
      error: 'Operation violates a data integrity rule.',
      code: 'CONSTRAINT_VIOLATION',
    });
    return;
  }

  if (pgErr?.code === '22P02') {
    res.status(400).json({
      error: 'Invalid identifier or input format.',
      code: 'INVALID_INPUT',
    });
    return;
  }

  console.error('Unhandled error:', err);
  res.status(500).json({
    error: 'Internal server error',
    code: 'INTERNAL_ERROR',
  });
}
