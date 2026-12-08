// The studio schedule is wall-clock time stored as a date-only value plus an
// "HH:mm" string, both interpreted as UTC (see docs/decisions.md).
export function sessionStartDate(session) {
  if (!session?.date || !session?.startTime) return null;
  return new Date(`${session.date.slice(0, 10)}T${session.startTime}:00.000Z`);
}

export function sessionHasStarted(session) {
  const start = sessionStartDate(session);
  return Boolean(start) && start <= new Date();
}

export function todayUtc() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export function isMembershipExpired(member) {
  if (!member?.membershipExpiry) return false;
  return new Date(member.membershipExpiry) < todayUtc();
}

export const BOOKING_STATUS_LABELS = {
  BOOKED: 'Booked',
  WAITLISTED: 'Waitlisted',
  CANCELLED: 'Cancelled',
  ATTENDED: 'Attended',
  NO_SHOW: 'No-show',
};

export const BOOKING_STATUS_TONES = {
  BOOKED: 'green',
  WAITLISTED: 'amber',
  CANCELLED: 'neutral',
  ATTENDED: 'blue',
  NO_SHOW: 'red',
};
