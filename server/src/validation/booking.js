import { z } from 'zod';

export const createBookingSchema = z
  .object({
    memberId: z.string().min(1, 'Member is required'),
    sessionId: z.string().min(1, 'Session is required'),
  })
  .strict();

// Goal 6 replaces this filter with the full searchable booking list. For now the
// management UI always works inside one session.
export const bookingFilterSchema = z
  .object({
    sessionId: z.string().min(1, 'Session is required'),
  })
  .strict();

export const settleBookingSchema = z
  .object({
    status: z.enum(['ATTENDED', 'NO_SHOW'], {
      errorMap: () => ({ message: 'Status must be ATTENDED or NO_SHOW' }),
    }),
  })
  .strict();
