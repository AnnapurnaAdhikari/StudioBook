import { prisma } from '../../src/lib/prisma.js';
import { hashPassword } from '../../src/lib/password.js';

// Hashing is intentionally expensive; cache per password so a test file that
// creates the same fixture users repeatedly is not dominated by bcrypt.
const hashCache = new Map();

async function cachedHash(password) {
  if (!hashCache.has(password)) {
    hashCache.set(password, await hashPassword(password));
  }
  return hashCache.get(password);
}

// Delete in child-to-parent order so foreign keys are respected. Kept in one
// place so later goals can extend it as tables are added.
export async function resetDatabase() {
  await prisma.bookingEvent.deleteMany();
  await prisma.booking.deleteMany();
  await prisma.sessionInstructor.deleteMany();
  await prisma.membershipAlertDismissal.deleteMany();
  await prisma.session.deleteMany();
  await prisma.member.deleteMany();
  await prisma.room.deleteMany();
  await prisma.class.deleteMany();
  await prisma.user.deleteMany();
}

export async function createUserDirect({
  name = 'Test User',
  email,
  password = 'Password123!',
  role = 'INSTRUCTOR',
}) {
  return prisma.user.create({
    data: { name, email, passwordHash: await cachedHash(password), role },
  });
}
