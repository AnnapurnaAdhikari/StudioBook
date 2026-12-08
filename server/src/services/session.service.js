import { prisma } from '../lib/prisma.js';
import { HttpError, notFound } from '../utils/httpError.js';
import {
  addDays,
  combineDateAndTime,
  intervalsOverlap,
  parseDateOnly,
  timeToMinutes,
} from '../utils/dates.js';

const MINUTES_PER_DAY = 24 * 60;

const sessionInclude = {
  class: {
    select: {
      id: true,
      title: true,
      discipline: true,
      defaultDuration: true,
      defaultCapacity: true,
      archived: true,
    },
  },
  room: { select: { id: true, name: true } },
  primaryInstructor: { select: { id: true, name: true, email: true, role: true } },
  coInstructors: {
    select: {
      instructor: { select: { id: true, name: true, email: true, role: true } },
    },
    orderBy: { createdAt: 'asc' },
  },
  bookings: { select: { status: true } },
  _count: { select: { bookings: true } },
};

function serializeSession(row) {
  const statuses = row.bookings?.map((booking) => booking.status) ?? [];
  const countStatus = (status) => statuses.filter((value) => value === status).length;

  return {
    id: row.id,
    classId: row.classId,
    roomId: row.roomId,
    primaryInstructorId: row.primaryInstructorId,
    date: row.date,
    startTime: row.startTime,
    duration: row.duration,
    capacity: row.capacity,
    bookedCount: row.bookedCount,
    waitlistCount: countStatus('WAITLISTED'),
    attendedCount: countStatus('ATTENDED'),
    noShowCount: countStatus('NO_SHOW'),
    cancelledCount: countStatus('CANCELLED'),
    bookingCount: row._count?.bookings ?? 0,
    class: row.class,
    room: row.room,
    primaryInstructor: row.primaryInstructor,
    coInstructors: (row.coInstructors ?? []).map((entry) => entry.instructor),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function ensureEndsSameDay(startTime, duration) {
  if (timeToMinutes(startTime) + duration > MINUTES_PER_DAY) {
    throw new HttpError(
      422,
      'A session must end on the same calendar day it starts',
      'INVALID_TIME_RANGE',
    );
  }
}

async function ensureInstructor(tx, instructorId) {
  const instructor = await tx.user.findUnique({ where: { id: instructorId } });
  if (!instructor || instructor.role !== 'INSTRUCTOR') {
    throw new HttpError(
      422,
      'The primary instructor must be an instructor account',
      'INVALID_INSTRUCTOR',
    );
  }
  return instructor;
}

async function ensureRoom(tx, roomId) {
  const room = await tx.room.findUnique({ where: { id: roomId } });
  if (!room || room.archived) {
    throw new HttpError(422, 'Select an existing, active room', 'INVALID_ROOM');
  }
  return room;
}

// Shared by manual scheduling now and recurring generation in Goal 7.
export async function assertNoScheduleConflicts({
  tx,
  date,
  startTime,
  duration,
  roomId,
  primaryInstructorId,
  excludeSessionId,
}) {
  const candidates = await tx.session.findMany({
    where: {
      ...(excludeSessionId ? { id: { not: excludeSessionId } } : {}),
      date: { gte: addDays(date, -1), lte: addDays(date, 1) },
      OR: [{ roomId }, { primaryInstructorId }],
    },
    include: {
      room: { select: { name: true } },
      primaryInstructor: { select: { name: true } },
      class: { select: { title: true } },
    },
  });

  const newStart = combineDateAndTime(date, startTime);
  const newEnd = new Date(newStart.getTime() + duration * 60 * 1000);

  const conflicts = [];
  for (const candidate of candidates) {
    const candidateStart = combineDateAndTime(candidate.date, candidate.startTime);
    const candidateEnd = new Date(
      candidateStart.getTime() + candidate.duration * 60 * 1000,
    );
    if (!intervalsOverlap(newStart, newEnd, candidateStart, candidateEnd)) continue;

    if (candidate.roomId === roomId) {
      conflicts.push({
        type: 'ROOM',
        sessionId: candidate.id,
        message: `Room ${candidate.room.name} is already booked for ${candidate.class.title} at ${candidate.startTime}`,
      });
    }
    if (candidate.primaryInstructorId === primaryInstructorId) {
      conflicts.push({
        type: 'INSTRUCTOR',
        sessionId: candidate.id,
        message: `${candidate.primaryInstructor.name} is already teaching ${candidate.class.title} at ${candidate.startTime}`,
      });
    }
  }

  if (conflicts.length > 0) {
    const uniqueMessages = [...new Set(conflicts.map((conflict) => conflict.message))];
    throw new HttpError(
      409,
      `Scheduling conflict: ${uniqueMessages.join('. ')}.`,
      'SCHEDULE_CONFLICT',
      { conflicts },
    );
  }
}

export async function listSessions({ classId, from, to } = {}) {
  const where = {};
  if (classId) where.classId = classId;
  if (from || to) {
    where.date = {};
    if (from) where.date.gte = parseDateOnly(from);
    if (to) where.date.lte = parseDateOnly(to);
  }

  const sessions = await prisma.session.findMany({
    where,
    include: sessionInclude,
    orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
  });

  return sessions.map(serializeSession);
}

// The instructor's single timetable: sessions they lead or co-teach. The query
// is scoped by the authenticated user id, never by a client-supplied id.
export async function listMySessions(userId) {
  const sessions = await prisma.session.findMany({
    where: {
      OR: [
        { primaryInstructorId: userId },
        { coInstructors: { some: { instructorId: userId } } },
      ],
    },
    include: sessionInclude,
    orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
  });

  return sessions.map(serializeSession);
}

export async function getSession(id) {
  const session = await prisma.session.findUnique({
    where: { id },
    include: sessionInclude,
  });
  if (!session) throw notFound('Session not found');
  return serializeSession(session);
}

export async function createSession(data) {
  const date = parseDateOnly(data.date);
  if (!date) throw new HttpError(422, 'That date does not exist', 'INVALID_DATE');

  return prisma.$transaction(async (tx) => {
    const classRow = await tx.class.findUnique({ where: { id: data.classId } });
    if (!classRow) throw notFound('Class not found');
    if (classRow.archived) {
      throw new HttpError(
        409,
        'Restore this class before scheduling new sessions',
        'CLASS_ARCHIVED',
      );
    }

    await ensureInstructor(tx, data.primaryInstructorId);
    await ensureRoom(tx, data.roomId);

    const duration = data.duration ?? classRow.defaultDuration;
    const capacity = data.capacity ?? classRow.defaultCapacity;
    ensureEndsSameDay(data.startTime, duration);

    await assertNoScheduleConflicts({
      tx,
      date,
      startTime: data.startTime,
      duration,
      roomId: data.roomId,
      primaryInstructorId: data.primaryInstructorId,
    });

    const session = await tx.session.create({
      data: {
        classId: data.classId,
        roomId: data.roomId,
        primaryInstructorId: data.primaryInstructorId,
        date,
        startTime: data.startTime,
        duration,
        capacity,
      },
      include: sessionInclude,
    });

    return serializeSession(session);
  });
}

export async function updateSession(id, data) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.session.findUnique({ where: { id } });
    if (!existing) throw notFound('Session not found');

    if (data.capacity !== undefined && data.capacity < existing.bookedCount) {
      throw new HttpError(
        409,
        `Capacity cannot be lower than the ${existing.bookedCount} seat(s) already booked.`,
        'CAPACITY_BELOW_BOOKINGS',
        { bookedCount: existing.bookedCount },
      );
    }

    const date = data.date ? parseDateOnly(data.date) : existing.date;
    const startTime = data.startTime ?? existing.startTime;
    const duration = data.duration ?? existing.duration;
    const capacity = data.capacity ?? existing.capacity;
    const roomId = data.roomId ?? existing.roomId;
    const primaryInstructorId =
      data.primaryInstructorId ?? existing.primaryInstructorId;

    await ensureInstructor(tx, primaryInstructorId);
    await ensureRoom(tx, roomId);
    ensureEndsSameDay(startTime, duration);

    await assertNoScheduleConflicts({
      tx,
      date,
      startTime,
      duration,
      roomId,
      primaryInstructorId,
      excludeSessionId: id,
    });

    const session = await tx.session.update({
      where: { id },
      data: { date, startTime, duration, capacity, roomId, primaryInstructorId },
      include: sessionInclude,
    });

    return serializeSession(session);
  });
}

export async function deleteSession(id) {
  const existing = await prisma.session.findUnique({
    where: { id },
    include: { _count: { select: { bookings: true } } },
  });
  if (!existing) throw notFound('Session not found');

  if (existing._count.bookings > 0) {
    throw new HttpError(
      409,
      'This session has booking history and cannot be deleted. Cancel it by removing its remaining bookings instead.',
      'SESSION_HAS_BOOKINGS',
    );
  }

  await prisma.session.delete({ where: { id } });
}
