import { prisma } from '../lib/prisma.js';
import { hashPassword } from '../lib/password.js';
import { HttpError } from '../utils/httpError.js';
import { serializeUser } from './auth.service.js';

export async function listUsers() {
  const users = await prisma.user.findMany({
    orderBy: [{ role: 'asc' }, { name: 'asc' }],
  });
  return users.map(serializeUser);
}

export async function createUser({ name, email, password, role }) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new HttpError(
      409,
      'An account with that email already exists',
      'EMAIL_IN_USE',
    );
  }

  const user = await prisma.user.create({
    data: {
      name,
      email,
      role,
      passwordHash: await hashPassword(password),
    },
  });

  return serializeUser(user);
}
