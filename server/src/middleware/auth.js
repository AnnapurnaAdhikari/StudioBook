import { prisma } from '../lib/prisma.js';
import { verifyToken } from '../lib/tokens.js';
import { HttpError } from '../utils/httpError.js';

export function extractBearerToken(req) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return null;
  return token;
}

// Authentication is always resolved from the database, so a deleted user or a
// changed role takes effect immediately rather than at token expiry.
export async function requireAuth(req, res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      throw new HttpError(401, 'Authentication required', 'UNAUTHENTICATED');
    }

    let payload;
    try {
      payload = verifyToken(token);
    } catch {
      throw new HttpError(401, 'Your session is invalid or has expired', 'UNAUTHENTICATED');
    }

    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) {
      throw new HttpError(401, 'Account no longer exists', 'UNAUTHENTICATED');
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...roles) {
  return function roleGuard(req, res, next) {
    if (!req.user) {
      return next(new HttpError(401, 'Authentication required', 'UNAUTHENTICATED'));
    }
    if (!roles.includes(req.user.role)) {
      return next(
        new HttpError(
          403,
          'Your role does not have permission to perform this action',
          'FORBIDDEN',
        ),
      );
    }
    next();
  };
}
