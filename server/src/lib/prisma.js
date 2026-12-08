import { PrismaClient } from '@prisma/client';

// A single Prisma client is reused across the process. In tests the same client
// points at the test database because env is configured before import.
export const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});
