import { prisma } from '../lib/prisma.js';
import { hashPassword, verifyPassword, DUMMY_HASH } from '../lib/password.js';
import { signToken } from '../lib/tokens.js';
import { ROLES } from '../constants.js';
import { HttpError } from '../utils/httpError.js';

export function serializeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

export async function authenticate({ email, password }) {
  const user = await prisma.user.findUnique({ where: { email } });

  // Always run a bcrypt comparison, even for an unknown email, so response
  // timing does not reveal whether the account exists.
  const passwordValid = await verifyPassword(
    password,
    user ? user.passwordHash : DUMMY_HASH,
  );

  if (!user || !passwordValid) {
    throw new HttpError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  return { token: signToken(user), user: serializeUser(user) };
}

// Public registration can only create instructors. Anyone can join to teach,
// but the booking-management staff role remains invite-only, so a public form
// can never grant studio-wide data access.
export async function register({ name, email, password }) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new HttpError(
      409,
      'An account with that email already exists',
      'EMAIL_IN_USE',
    );
  }

  try {
    const user = await prisma.user.create({
      data: {
        name,
        email,
        role: ROLES.INSTRUCTOR,
        passwordHash: await hashPassword(password),
      },
    });

    return { token: signToken(user), user: serializeUser(user) };
  } catch (error) {
    // Two simultaneous registrations for the same email: the unique index wins
    // and the loser gets the same friendly conflict as the pre-check above.
    if (error?.code === 'P2002') {
      throw new HttpError(
        409,
        'An account with that email already exists',
        'EMAIL_IN_USE',
      );
    }
    throw error;
  }
}
