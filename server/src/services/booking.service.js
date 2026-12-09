import { prisma } from '../lib/prisma.js';
import { ROLES } from '../constants.js';
import { HttpError, notFound } from '../utils/httpError.js';
import { combineDateAndTime, formatDateOnly, toDateOnly } from '../utils/dates.js';
import { isUniqueConstraintError } from '../utils/prismaErrors.js';
import { sessionVisibilityWhere } from '../utils/visibility.js';

const ACTIVE_STATUSES = ['BOOKED', 'WAITLISTED'];

const STATUS_LABELS = {
  BOOKED: 'booked',
  WAITLISTED: 'waitlisted',
  CANCELLED: 'cancelled',
  ATTENDED: 'attended',
  NO_SHOW: 'marked no-show',
};

const bookingInclude = {
  member: {
    select: { id: true, name: true, email: true, membershipExpiry: true },
  },
  session: {
    select: {
      id: true,
      date: true,
      startTime: true,
      duration: true,
      capacity: true,
      bookedCount: true,
      room: { select: { id: true, name: true } },
      class: { select: { id: true, title: true, archived: true } },
    },
  },
};

function serializeBooking(row) {
  return {
    id: row.id,
    status: row.status,
    bookedAt: row.bookedAt,
    cancelledAt: row.cancelledAt,
    settledAt: row.settledAt,
    memberId: row.memberId,
    sessionId: row.sessionId,
    member: row.member,
    session: row.session,
  };
}

function serializeEvent(row) {
  return {
    id: row.id,
    type: row.type,
    fromStatus: row.fromStatus,
    toStatus: row.toStatus,
    note: row.note,
    createdAt: row.createdAt,
    actor: row.actor
      ? { id: row.actor.id, name: row.actor.name, role: row.actor.role }
      : null,
  };
}

function sessionStart(session) {
  return combineDateAndTime(session.date, session.startTime);
}

function label(status) {
  return STATUS_LABELS[status] ?? status.toLowerCase();
}

async function recordEvent(tx, { bookingId, type, fromStatus, toStatus, actorId }) {
  await tx.bookingEvent.create({
    data: { bookingId, type, fromStatus, toStatus, actorId },
  });
}

// Booking visibility mirrors session visibility: staff see everything, while an
// instructor sees only sessions they lead or co-teach. The shared helper keeps
// the booking list, its filter options and the dashboard in agreement.
const viewerSessionScope = sessionVisibilityWhere;

// SQLite's LIKE is case-insensitive for ASCII, while PostgreSQL needs the
// explicit mode flag. Prisma rejects `mode` on SQLite, so it is only added for
// the deployment provider.
const INSENSITIVE_MODE =
  process.env.DATABASE_PROVIDER === 'postgresql'
    ? { mode: 'insensitive' }
    : {};

function containsSearch(value) {
  return { contains: value, ...INSENSITIVE_MODE };
}

// Sorting is applied on the server. `bookedAt` and `id` tie-breakers keep the
// order deterministic so pagination cannot repeat or skip rows.
function bookingOrderBy(sort, direction) {
  if (sort === 'status') {
    return [{ status: direction }, { bookedAt: 'asc' }, { id: 'asc' }];
  }
  if (sort === 'session') {
    // Prisma accepts one field per relation-order object, so date and start
    // time are separate entries.
    return [
      { session: { date: direction } },
      { session: { startTime: direction } },
      { bookedAt: 'asc' },
      { id: 'asc' },
    ];
  }
  return [{ bookedAt: direction }, { id: 'asc' }];
}

function viewerSessionWhere(filters, user) {
  const sessionWhere = { ...viewerSessionScope(user) };
  if (filters.classId) sessionWhere.classId = filters.classId;
  if (filters.sessionId) sessionWhere.id = filters.sessionId;
  return sessionWhere;
}

// Goal 6: one server-side list across every session the viewer can see. Search,
// filters, sorting and pagination all happen in the database; the browser only
// renders the page it receives.
export async function listBookings(filters, user) {
  const {
    search,
    classId,
    sessionId,
    status,
    sort,
    direction,
    page,
    pageSize,
  } = filters;

  // Preserve the earlier single-session contract for staff while instructors
  // simply get an empty page for a session they cannot see (no existence leak).
  if (sessionId && user.role === ROLES.STAFF) {
    const session = await prisma.session.findUnique({
      where: { id: sessionId },
      select: { id: true },
    });
    if (!session) throw notFound('Session not found');
  }

  const where = { session: viewerSessionWhere({ classId, sessionId }, user) };
  if (status) where.status = status;
  if (search) {
    where.OR = [
      { member: { name: containsSearch(search) } },
      { member: { email: containsSearch(search) } },
    ];
  }

  const total = await prisma.booking.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  // Clamp out-of-range pages to the last page instead of returning a confusing
  // "page 9 of 2" response.
  const effectivePage = Math.min(page, totalPages);

  const rows = await prisma.booking.findMany({
    where,
    include: bookingInclude,
    orderBy: bookingOrderBy(sort, direction),
    skip: (effectivePage - 1) * pageSize,
    take: pageSize,
  });

  return {
    bookings: rows.map(serializeBooking),
    pagination: {
      page: effectivePage,
      pageSize,
      total,
      totalPages,
      hasNextPage: effectivePage < totalPages,
      hasPreviousPage: effectivePage > 1,
    },
    filters: {
      search: search ?? null,
      classId: classId ?? null,
      sessionId: sessionId ?? null,
      status: status ?? null,
      sort,
      direction,
    },
  };
}

// Filter choices are scoped the same way as the list, so an instructor cannot
// discover another instructor's classes or sessions from the dropdowns.
export async function listBookingOptions(user) {
  const sessions = await prisma.session.findMany({
    where: viewerSessionScope(user),
    select: {
      id: true,
      classId: true,
      date: true,
      startTime: true,
      class: { select: { id: true, title: true, archived: true } },
      room: { select: { name: true } },
    },
    orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
  });

  const classesById = new Map();
  for (const session of sessions) {
    classesById.set(session.class.id, {
      id: session.class.id,
      title: session.class.title,
      archived: session.class.archived,
    });
  }

  return {
    classes: [...classesById.values()].sort((a, b) =>
      a.title.localeCompare(b.title),
    ),
    sessions: sessions.map((session) => ({
      id: session.id,
      classId: session.classId,
      classTitle: session.class.title,
      date: session.date,
      startTime: session.startTime,
      room: session.room.name,
    })),
  };
}

export async function createBooking({ memberId, sessionId }, actor) {
  try {
    return await prisma.$transaction(async (tx) => {
      const session = await tx.session.findUnique({ where: { id: sessionId } });
      if (!session) throw notFound('Session not found');

      const member = await tx.member.findUnique({ where: { id: memberId } });
      if (!member) throw notFound('Member not found');

      // The membership is valid through the expiry date; it has passed only
      // once that whole day is behind the studio's current date.
      const today = toDateOnly(new Date());
      if (member.membershipExpiry < today) {
        throw new HttpError(
          409,
          `${member.name}'s membership expired on ${formatDateOnly(member.membershipExpiry)}. Update the expiry date before booking.`,
          'MEMBERSHIP_EXPIRED',
          { membershipExpiry: member.membershipExpiry },
        );
      }

      const existing = await tx.booking.findFirst({
        where: {
          memberId,
          sessionId,
          status: { in: ACTIVE_STATUSES },
        },
      });
      if (existing) {
        throw new HttpError(
          409,
          `${member.name} already has a ${label(existing.status)} booking for this session.`,
          'ALREADY_BOOKED',
          { bookingId: existing.id, status: existing.status },
        );
      }

      // Atomic seat reservation. Only one request can move bookedCount from
      // capacity-1 to capacity, so the last seat cannot be taken twice.
      const reserved = await tx.session.updateMany({
        where: { id: sessionId, bookedCount: { lt: session.capacity } },
        data: { bookedCount: { increment: 1 } },
      });
      const status = reserved.count === 1 ? 'BOOKED' : 'WAITLISTED';

      const booking = await tx.booking.create({
        data: { memberId, sessionId, status, activeSlot: 1 },
        include: bookingInclude,
      });

      await recordEvent(tx, {
        bookingId: booking.id,
        type: 'CREATED',
        toStatus: status,
        actorId: actor.id,
      });

      return serializeBooking(booking);
    });
  } catch (error) {
    // Two simultaneous requests from the same member can both pass the check
    // above; the portable partial-unique emulation rejects the second insert.
    if (isUniqueConstraintError(error)) {
      throw new HttpError(
        409,
        'This member already has an active booking for this session.',
        'ALREADY_BOOKED',
      );
    }
    throw error;
  }
}

export async function cancelBooking(id, actor) {
  return prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id },
      include: bookingInclude,
    });
    if (!booking) throw notFound('Booking not found');

    if (!ACTIVE_STATUSES.includes(booking.status)) {
      throw new HttpError(
        409,
        `Only a Booked or Waitlisted booking can be cancelled. This booking is already ${label(booking.status)}.`,
        'INVALID_TRANSITION',
      );
    }

    if (
      booking.status === 'BOOKED' &&
      sessionStart(booking.session) <= new Date()
    ) {
      throw new HttpError(
        409,
        'This session has already started. Record attendance instead of cancelling a booked seat.',
        'INVALID_TRANSITION',
      );
    }

    const wasBooked = booking.status === 'BOOKED';
    const cancelled = await tx.booking.update({
      where: { id },
      data: { status: 'CANCELLED', cancelledAt: new Date(), activeSlot: null },
      include: bookingInclude,
    });

    await recordEvent(tx, {
      bookingId: id,
      type: 'STATUS_CHANGED',
      fromStatus: booking.status,
      toStatus: 'CANCELLED',
      actorId: actor.id,
    });

    let promoted = null;
    if (wasBooked) {
      await tx.session.update({
        where: { id: booking.sessionId },
        data: { bookedCount: { decrement: 1 } },
      });

      // FIFO: the waitlisted booking that has been waiting longest takes the
      // freed seat. id breaks ties when two rows share a millisecond.
      const next = await tx.booking.findFirst({
        where: { sessionId: booking.sessionId, status: 'WAITLISTED' },
        orderBy: [{ bookedAt: 'asc' }, { id: 'asc' }],
      });

      if (next) {
        const promotedRow = await tx.booking.update({
          where: { id: next.id },
          data: { status: 'BOOKED' },
          include: bookingInclude,
        });
        await recordEvent(tx, {
          bookingId: next.id,
          type: 'STATUS_CHANGED',
          fromStatus: 'WAITLISTED',
          toStatus: 'BOOKED',
          actorId: actor.id,
        });
        await tx.session.update({
          where: { id: booking.sessionId },
          data: { bookedCount: { increment: 1 } },
        });
        promoted = serializeBooking(promotedRow);
      }
    }

    return { booking: serializeBooking(cancelled), promoted };
  });
}

export async function settleBooking(id, { status }, actor) {
  return prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id },
      include: bookingInclude,
    });
    if (!booking) throw notFound('Booking not found');

    if (booking.status !== 'BOOKED') {
      throw new HttpError(
        409,
        `Only a Booked booking can be settled as attended or no-show. This booking is already ${label(booking.status)}.`,
        'INVALID_TRANSITION',
      );
    }

    const start = sessionStart(booking.session);
    if (new Date() < start) {
      throw new HttpError(
        409,
        `Attendance can only be recorded once the session has started. It starts on ${formatDateOnly(booking.session.date)} at ${booking.session.startTime}.`,
        'INVALID_TRANSITION',
      );
    }

    const settled = await tx.booking.update({
      where: { id },
      data: { status, settledAt: new Date(), activeSlot: null },
      include: bookingInclude,
    });

    await recordEvent(tx, {
      bookingId: id,
      type: 'STATUS_CHANGED',
      fromStatus: 'BOOKED',
      toStatus: status,
      actorId: actor.id,
    });

    // bookedCount tracks currently booked seats. A settled seat is no longer
    // bookable, and the session is in the past, so the live counter drops.
    await tx.session.update({
      where: { id: booking.sessionId },
      data: { bookedCount: { decrement: 1 } },
    });

    return serializeBooking(settled);
  });
}

const eventActorSelect = { select: { id: true, name: true, role: true } };

// Goal 9: one booking's append-only timeline. Staff see every booking; an
// instructor sees only bookings on sessions they lead or co-teach, and receives
// the same 404 as an unknown id so the endpoint does not reveal other sessions.
export async function getBookingHistory(id, user) {
  const booking = await prisma.booking.findFirst({
    where: { id, session: viewerSessionScope(user) },
    include: bookingInclude,
  });
  if (!booking) throw notFound('Booking not found');

  const events = await prisma.bookingEvent.findMany({
    where: { bookingId: id },
    include: { actor: eventActorSelect },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });

  return {
    booking: serializeBooking(booking),
    timeline: events.map(serializeEvent),
    immutable: true,
  };
}

// Notes are the only timeline entry a user can add after the fact. Existing
// events are never updated or deleted: this module exposes no such operation
// and no route accepts an event id.
export async function addBookingNote(id, { note }, actor) {
  const booking = await prisma.booking.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!booking) throw notFound('Booking not found');

  const event = await prisma.bookingEvent.create({
    data: { bookingId: id, type: 'NOTE', note, actorId: actor.id },
    include: { actor: eventActorSelect },
  });

  return serializeEvent(event);
}
