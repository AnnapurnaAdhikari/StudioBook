import { prisma } from '../lib/prisma.js';
import { ROLES } from '../constants.js';
import { HttpError, notFound } from '../utils/httpError.js';
import { isUniqueConstraintError } from '../utils/prismaErrors.js';
import { getSession } from './session.service.js';

async function loadSessionAndInstructor(sessionId, instructorId) {
  const session = await prisma.session.findUnique({
    where: { id: sessionId },
    select: { id: true, primaryInstructorId: true },
  });
  if (!session) throw notFound('Session not found');

  const instructor = await prisma.user.findUnique({
    where: { id: instructorId },
    select: { id: true, name: true, role: true },
  });
  if (!instructor) throw notFound('Instructor not found');

  return { session, instructor };
}

export async function addCoInstructor(sessionId, instructorId) {
  const { session, instructor } = await loadSessionAndInstructor(
    sessionId,
    instructorId,
  );

  if (instructor.role !== ROLES.INSTRUCTOR) {
    throw new HttpError(
      422,
      'Only an instructor account can be added as a co-instructor',
      'NOT_AN_INSTRUCTOR',
    );
  }

  if (session.primaryInstructorId === instructorId) {
    throw new HttpError(
      409,
      `${instructor.name} is already the primary instructor for this session.`,
      'PRIMARY_INSTRUCTOR',
    );
  }

  try {
    await prisma.sessionInstructor.create({
      data: { sessionId, instructorId },
    });
  } catch (error) {
    // The unique (sessionId, instructorId) index settles simultaneous adds.
    if (isUniqueConstraintError(error)) {
      throw new HttpError(
        409,
        `${instructor.name} is already a co-instructor for this session.`,
        'ALREADY_CO_INSTRUCTOR',
      );
    }
    throw error;
  }

  return getSession(sessionId);
}

export async function removeCoInstructor(sessionId, instructorId) {
  const session = await prisma.session.findUnique({
    where: { id: sessionId },
    select: { id: true },
  });
  if (!session) throw notFound('Session not found');

  const removed = await prisma.sessionInstructor.deleteMany({
    where: { sessionId, instructorId },
  });

  if (removed.count === 0) {
    throw new HttpError(
      404,
      'That instructor is not a co-instructor for this session.',
      'CO_INSTRUCTOR_NOT_FOUND',
    );
  }

  return getSession(sessionId);
}
