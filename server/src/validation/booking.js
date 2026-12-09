import { z } from 'zod';
import { BOOKING_STATUS } from '../constants.js';

export const createBookingSchema = z
  .object({
    memberId: z.string().min(1, 'Member is required'),
    sessionId: z.string().min(1, 'Session is required'),
  })
  .strict();

// Query strings arrive as text and empty values mean "no filter". Wrapping the
// schema keeps `?search=&status=` equivalent to omitting them instead of
// failing validation.
function optionalQuery(schema) {
  return z.preprocess((value) => (value === '' ? undefined : value), schema);
}

const optionalText = (max) =>
  optionalQuery(
    z
      .string()
      .trim()
      .max(max, `Search text must be ${max} characters or fewer`)
      .optional(),
  );

const pageNumber = (fallback, max) =>
  optionalQuery(
    z.coerce
      .number({ invalid_type_error: 'Must be a number' })
      .int('Must be a whole number')
      .min(1, 'Must be at least 1')
      .max(max, `Must be at most ${max}`)
      .default(fallback),
  );

export const BOOKING_SORTS = ['bookedAt', 'status', 'session'];
export const SORT_DIRECTIONS = ['asc', 'desc'];

// Goal 6: the server performs text search, filtering, sorting and pagination.
// Every filter is optional so the same endpoint still serves a single session
// (the booking modal) and the studio-wide list.
export const bookingFilterSchema = z
  .object({
    search: optionalText(120),
    classId: optionalQuery(z.string().min(1).optional()),
    sessionId: optionalQuery(z.string().min(1).optional()),
    status: optionalQuery(z.enum(Object.values(BOOKING_STATUS)).optional()),
    sort: optionalQuery(z.enum(BOOKING_SORTS).default('bookedAt')),
    direction: optionalQuery(z.enum(SORT_DIRECTIONS).default('asc')),
    page: pageNumber(1, 1000000),
    pageSize: pageNumber(20, 100),
  })
  .strict();

export const settleBookingSchema = z
  .object({
    status: z.enum(['ATTENDED', 'NO_SHOW'], {
      errorMap: () => ({ message: 'Status must be ATTENDED or NO_SHOW' }),
    }),
  })
  .strict();

// Goal 9: staff notes are appended to the timeline, never edited. Trimming here
// means a note of only spaces is rejected instead of stored as an empty entry.
export const bookingNoteSchema = z
  .object({
    note: z
      .string()
      .trim()
      .min(1, 'Write a note before saving')
      .max(1000, 'Notes must be 1000 characters or fewer'),
  })
  .strict();
