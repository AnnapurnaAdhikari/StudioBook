import { prisma } from '../lib/prisma.js';
import { verifyPassword, DUMMY_HASH } from '../lib/password.js';
import { signToken } from '../lib/tokens.js';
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
