// Time is modelled as studio wall-clock time: a date-only value plus an "HH:mm"
// start time, deliberately not as a UTC instant. This keeps the displayed date
// and time stable no matter which timezone a viewer's browser is in. The studio
// timezone is UTC for this project; see docs/decisions.md.

export const STUDIO_TIME_ZONE = 'UTC';

export function parseDateOnly(value) {
  // Accepts "YYYY-MM-DD" and returns midnight UTC for that calendar date.
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const [, year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (
    date.getUTCFullYear() !== Number(year) ||
    date.getUTCMonth() !== Number(month) - 1 ||
    date.getUTCDate() !== Number(day)
  ) {
    return null;
  }
  return date;
}

export function toDateOnly(date = new Date()) {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

export function formatDateOnly(date) {
  return date.toISOString().slice(0, 10);
}

export function addDays(date, days) {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

// Monday 00:00 UTC of the week containing the given instant. The studio week
// starts on Monday for attendance reporting; JavaScript's getUTCDay() uses
// Sunday as 0, hence the +6 shift.
export function startOfWeek(date = new Date()) {
  const day = toDateOnly(date);
  const daysSinceMonday = (day.getUTCDay() + 6) % 7;
  return addDays(day, -daysSinceMonday);
}

export function timeToMinutes(time) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

export function combineDateAndTime(date, time) {
  const minutes = timeToMinutes(time);
  return new Date(date.getTime() + minutes * 60 * 1000);
}

export function sessionEnd(date, time, durationMinutes) {
  return new Date(combineDateAndTime(date, time).getTime() + durationMinutes * 60 * 1000);
}

// Interval overlap: A_start < B_end AND B_start < A_end
export function intervalsOverlap(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && bStart < aEnd;
}
