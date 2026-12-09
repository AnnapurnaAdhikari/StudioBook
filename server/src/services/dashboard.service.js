import { prisma } from '../lib/prisma.js';
import { ROLES } from '../constants.js';
import { addDays, formatDateOnly, startOfWeek, toDateOnly } from '../utils/dates.js';
import { sessionVisibilityWhere } from '../utils/visibility.js';

// Fixed presentation order. The UI can render whatever the API sends, but a
// stable order keeps the dashboard from reshuffling between refreshes.
const STATUS_ORDER = ['BOOKED', 'WAITLISTED', 'ATTENDED', 'NO_SHOW', 'CANCELLED'];
const ATTENDANCE_STATUSES = ['ATTENDED', 'NO_SHOW', 'CANCELLED'];
const WEEK_COUNT = 8;

function statusBreakdown(rows) {
  const counts = new Map(rows.map((row) => [row.status, row._count._all]));
  const result = STATUS_ORDER.map((status) => ({
    status,
    count: counts.get(status) ?? 0,
  }));

  // Defensive: if a status is ever added to the database without updating this
  // list, show it rather than silently dropping its bookings.
  for (const row of rows) {
    if (!STATUS_ORDER.includes(row.status)) {
      result.push({ status: row.status, count: row._count._all });
    }
  }
  return result;
}

// Bookings are stored per session, and Prisma cannot group by a relation field.
// Group by session first, then roll those counts up to the class in one extra
// query. This keeps the heavy counting inside the database.
async function classBreakdown(perSessionRows) {
  if (perSessionRows.length === 0) return [];

  const sessions = await prisma.session.findMany({
    where: { id: { in: perSessionRows.map((row) => row.sessionId) } },
    select: {
      id: true,
      class: { select: { id: true, title: true, archived: true } },
    },
  });
  const countBySession = new Map(
    perSessionRows.map((row) => [row.sessionId, row._count._all]),
  );
  const byClass = new Map();

  for (const session of sessions) {
    const entry = byClass.get(session.class.id) ?? {
      classId: session.class.id,
      title: session.class.title,
      archived: session.class.archived,
      count: 0,
    };
    entry.count += countBySession.get(session.id) ?? 0;
    byClass.set(session.class.id, entry);
  }

  return [...byClass.values()].sort(
    (a, b) => b.count - a.count || a.title.localeCompare(b.title),
  );
}

// Attendance is bucketed into Monday-to-Sunday weeks in the studio's UTC
// calendar. The current week is the last bucket, so "the last eight weeks"
// includes the week in progress rather than waiting for it to finish.
function emptyWeeks(firstWeekStart) {
  return Array.from({ length: WEEK_COUNT }, (_, index) => {
    const weekStart = addDays(firstWeekStart, index * 7);
    return {
      weekStart: formatDateOnly(weekStart),
      weekEnd: formatDateOnly(addDays(weekStart, 6)),
      attended: 0,
      noShow: 0,
      cancelled: 0,
    };
  });
}

function fillAttendance(weeks, rows, firstWeekStart) {
  const weekMs = 7 * 24 * 60 * 60 * 1000;
  for (const row of rows) {
    const sessionDate = toDateOnly(row.session.date);
    const index = Math.floor((sessionDate.getTime() - firstWeekStart.getTime()) / weekMs);
    if (index < 0 || index >= WEEK_COUNT) continue;

    if (row.status === 'ATTENDED') weeks[index].attended += 1;
    else if (row.status === 'NO_SHOW') weeks[index].noShow += 1;
    else if (row.status === 'CANCELLED') weeks[index].cancelled += 1;
  }
}

export async function getDashboard(user) {
  const now = new Date();
  const today = toDateOnly(now);
  const tomorrow = addDays(today, 1);

  const weekStart = startOfWeek(now);
  const weekEnd = addDays(weekStart, 7);
  const firstWeekStart = addDays(weekStart, -(WEEK_COUNT - 1) * 7);

  const sessionScope = sessionVisibilityWhere(user);
  const bookingScope = { session: sessionScope };

  const [
    sessionsToday,
    bookingsMadeToday,
    noShowsThisWeek,
    waitlistedMembers,
    statusRows,
    perSessionRows,
    attendanceRows,
  ] = await Promise.all([
    prisma.session.count({ where: { ...sessionScope, date: today } }),

    // "Bookings made today" is about creation, not current state: a booking
    // created and cancelled later the same day is still a booking made today.
    prisma.booking.count({
      where: {
        ...bookingScope,
        bookedAt: { gte: today, lt: tomorrow },
      },
    }),

    prisma.booking.count({
      where: {
        ...bookingScope,
        status: 'NO_SHOW',
        session: { ...sessionScope, date: { gte: weekStart, lt: weekEnd } },
      },
    }),

    // Distinct members, so one member waiting on two sessions counts once.
    prisma.booking.groupBy({
      by: ['memberId'],
      where: { ...bookingScope, status: 'WAITLISTED' },
    }),

    prisma.booking.groupBy({
      by: ['status'],
      where: bookingScope,
      _count: { _all: true },
    }),

    prisma.booking.groupBy({
      by: ['sessionId'],
      where: bookingScope,
      _count: { _all: true },
    }),

    prisma.booking.findMany({
      where: {
        ...bookingScope,
        status: { in: ATTENDANCE_STATUSES },
        session: {
          ...sessionScope,
          date: { gte: firstWeekStart, lt: weekEnd },
        },
      },
      select: {
        status: true,
        session: { select: { date: true } },
      },
    }),
  ]);

  const weeks = emptyWeeks(firstWeekStart);
  fillAttendance(weeks, attendanceRows, firstWeekStart);

  return {
    generatedAt: now.toISOString(),
    scope:
      user.role === ROLES.STAFF
        ? { type: 'STUDIO', label: 'Studio-wide' }
        : { type: 'INSTRUCTOR', label: 'Your sessions' },
    period: {
      today: formatDateOnly(today),
      weekStart: formatDateOnly(weekStart),
      weekEnd: formatDateOnly(addDays(weekStart, 6)),
      attendanceWeeks: WEEK_COUNT,
    },
    headline: {
      sessionsToday,
      bookingsMadeToday,
      noShowsThisWeek,
      waitlistedMembers: waitlistedMembers.length,
    },
    breakdowns: {
      byStatus: statusBreakdown(statusRows),
      byClass: await classBreakdown(perSessionRows),
    },
    attendanceByWeek: weeks,
  };
}
