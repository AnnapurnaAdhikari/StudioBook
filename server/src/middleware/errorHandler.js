import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';
import { HttpError } from '../utils/httpError.js';
import { env } from '../config/env.js';

export function errorHandler(err, req, res, _next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({
      error: {
        message: err.message,
        code: err.code,
        ...(err.details ? { details: err.details } : {}),
      },
    });
  }

  if (err instanceof ZodError) {
    return res.status(422).json({
      error: {
        message: 'Validation failed',
        code: 'VALIDATION_ERROR',
        details: err.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
    });
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      return res.status(409).json({
        error: {
          message: 'A record with those details already exists',
          code: 'CONFLICT',
        },
      });
    }
    if (err.code === 'P2025') {
      return res.status(404).json({
        error: { message: 'Resource not found', code: 'NOT_FOUND' },
      });
    }
  }

  // Log unexpected errors server-side, but never leak internals to clients in
  // production.
  console.error('[unhandled]', err);
  return res.status(500).json({
    error: {
      message: 'An unexpected server error occurred',
      code: 'INTERNAL_ERROR',
      ...(env.NODE_ENV !== 'production' ? { detail: err.message } : {}),
    },
  });
}
