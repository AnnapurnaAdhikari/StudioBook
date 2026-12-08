import { prisma } from '../lib/prisma.js';
import { HttpError, notFound } from '../utils/httpError.js';

export async function listRooms() {
  return prisma.room.findMany({
    where: { archived: false },
    orderBy: { name: 'asc' },
  });
}

export async function createRoom({ name }) {
  const existing = await prisma.room.findUnique({ where: { name } });
  if (existing) {
    throw new HttpError(409, 'A room with that name already exists', 'ROOM_NAME_IN_USE');
  }

  return prisma.room.create({ data: { name } });
}
