import { prisma } from '../lib/prisma.js';
import { HttpError, notFound } from '../utils/httpError.js';
import { combineDateAndTime, formatDateOnly, toDateOnly } from '../utils/dates.js';
import { isUniqueConstraintError } from '../utils/prismaErrors.js';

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

// Safe to call outside a transaction too; it only reads the session.
export async function listBookings({ sessionId }) {
  const session = await prisma.session.findUnique({ where: { id: sessionId } });
  if (!session) throw notFound('Session not found');

  const bookings = await prisma.booking.findMany({
    where: { sessionId },
    include: bookingInclude,
    orderBy: [{ bookedAt: 'asc' }, { id: 'asc' }],
  });

  return bookings.map(serializeBooking);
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
