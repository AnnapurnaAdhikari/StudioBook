import { prisma } from '../lib/prisma.js';
import { HttpError, notFound } from '../utils/httpError.js';
import { addDays, parseDateOnly, toDateOnly } from '../utils/dates.js';

// A membership is valid through its expiry date, so an expiry of "today" still
// belongs in the alert window. The window therefore includes everything up to
// and including seven days from the studio's current date.
export const ALERT_WINDOW_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

function daysBetween(later, earlier) {
  return Math.round((later.getTime() - earlier.getTime()) / DAY_MS);
}

// Dismissals are matched against the exact expiry date that was seen. A later
// expiry date is a different alert and is not suppressed by the old dismissal.
function isDismissed(member) {
  return member.alertDismissals.some(
    (dismissal) =>
      dismissal.expiryDate.getTime() === member.membershipExpiry.getTime(),
  );
}

export async function listMembershipAlerts() {
  const today = toDateOnly(new Date());
  const windowEnd = addDays(today, ALERT_WINDOW_DAYS);

  const members = await prisma.member.findMany({
    where: { membershipExpiry: { lte: windowEnd } },
    select: {
      id: true,
      name: true,
      email: true,
      membershipExpiry: true,
      alertDismissals: { select: { expiryDate: true } },
    },
    orderBy: [{ membershipExpiry: 'asc' }, { name: 'asc' }],
  });

  const alerts = members
    .filter((member) => !isDismissed(member))
    .map((member) => {
      const daysUntilExpiry = daysBetween(member.membershipExpiry, today);
      return {
        id: member.id,
        name: member.name,
        email: member.email,
        membershipExpiry: member.membershipExpiry,
        daysUntilExpiry,
        status: daysUntilExpiry < 0 ? 'EXPIRED' : 'EXPIRING',
      };
    });

  return {
    alerts,
    count: alerts.length,
    today,
    windowEnd,
  };
}

export async function dismissMembershipAlert(memberId, { expiryDate }, actor) {
  const member = await prisma.member.findUnique({ where: { id: memberId } });
  if (!member) throw notFound('Member not found');

  const seenExpiry = parseDateOnly(expiryDate);
  if (member.membershipExpiry.getTime() !== seenExpiry.getTime()) {
    throw new HttpError(
      409,
      'This membership expiry has changed since the alerts loaded. Refresh before dismissing.',
      'ALERT_CHANGED',
      { membershipExpiry: member.membershipExpiry },
    );
  }

  const today = toDateOnly(new Date());
  if (member.membershipExpiry > addDays(today, ALERT_WINDOW_DAYS)) {
    throw new HttpError(
      409,
      'This membership is not inside the seven-day alert window.',
      'ALERT_NOT_DUE',
    );
  }

  // Dismissing the same expiry twice is harmless and keeps the original actor
  // current; the unique (memberId, expiryDate) key prevents duplicate rows.
  const dismissal = await prisma.membershipAlertDismissal.upsert({
    where: {
      memberId_expiryDate: {
        memberId,
        expiryDate: member.membershipExpiry,
      },
    },
    update: { dismissedById: actor.id, dismissedAt: new Date() },
    create: {
      memberId,
      expiryDate: member.membershipExpiry,
      dismissedById: actor.id,
    },
  });

  return {
    memberId,
    expiryDate: member.membershipExpiry,
    dismissedAt: dismissal.dismissedAt,
    count: (await listMembershipAlerts()).count,
  };
}
