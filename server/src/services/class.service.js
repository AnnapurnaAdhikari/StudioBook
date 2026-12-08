import { prisma } from '../lib/prisma.js';
import { HttpError, notFound } from '../utils/httpError.js';

function serializeClass(classRow) {
  return {
    id: classRow.id,
    title: classRow.title,
    description: classRow.description,
    discipline: classRow.discipline,
    defaultDuration: classRow.defaultDuration,
    defaultCapacity: classRow.defaultCapacity,
    archived: classRow.archived,
    archivedAt: classRow.archivedAt,
    createdAt: classRow.createdAt,
    updatedAt: classRow.updatedAt,
    sessionCount: classRow._count?.sessions ?? 0,
  };
}

const withCount = {
  _count: { select: { sessions: true } },
};

export async function listClasses(status = 'active') {
  const where =
    status === 'all' ? {} : status === 'archived' ? { archived: true } : { archived: false };

  const classes = await prisma.class.findMany({
    where,
    orderBy: [{ archived: 'asc' }, { title: 'asc' }],
    include: withCount,
  });

  return classes.map(serializeClass);
}

export async function getClass(id) {
  const classRow = await prisma.class.findUnique({
    where: { id },
    include: withCount,
  });
  if (!classRow) throw notFound('Class not found');
  return serializeClass(classRow);
}

export async function createClass(data) {
  const classRow = await prisma.class.create({
    data,
    include: withCount,
  });
  return serializeClass(classRow);
}

export async function updateClass(id, data) {
  const existing = await prisma.class.findUnique({ where: { id } });
  if (!existing) throw notFound('Class not found');

  const classRow = await prisma.class.update({
    where: { id },
    data,
    include: withCount,
  });
  return serializeClass(classRow);
}

// Archiving is a soft state change. Sessions and bookings are deliberately left
// untouched so historical data remains intact.
export async function archiveClass(id) {
  const existing = await prisma.class.findUnique({ where: { id } });
  if (!existing) throw notFound('Class not found');
  if (existing.archived) {
    throw new HttpError(409, 'This class is already archived', 'ALREADY_ARCHIVED');
  }

  const classRow = await prisma.class.update({
    where: { id },
    data: { archived: true, archivedAt: new Date() },
    include: withCount,
  });
  return serializeClass(classRow);
}

export async function restoreClass(id) {
  const existing = await prisma.class.findUnique({ where: { id } });
  if (!existing) throw notFound('Class not found');
  if (!existing.archived) {
    throw new HttpError(409, 'This class is not archived', 'NOT_ARCHIVED');
  }

  const classRow = await prisma.class.update({
    where: { id },
    data: { archived: false, archivedAt: null },
    include: withCount,
  });
  return serializeClass(classRow);
}
