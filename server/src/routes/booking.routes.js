import { Router } from 'express';
import {
  addNote,
  cancel,
  create,
  history,
  index,
  options,
  settle,
} from '../controllers/booking.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { ROLES } from '../constants.js';
import {
  bookingNoteSchema,
  createBookingSchema,
  settleBookingSchema,
} from '../validation/booking.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const bookingRouter = Router();

// Reading bookings is available to both roles; the service scopes instructors
// to the sessions they lead or co-teach. Mutations stay staff-only.
bookingRouter.use(requireAuth);

bookingRouter.get('/options', asyncHandler(options));
bookingRouter.get('/', asyncHandler(index));

// Goal 9: the timeline is readable by anyone who can see the booking and notes
// can only be appended by staff. No event update or delete route exists.
bookingRouter.get('/:id/history', asyncHandler(history));
bookingRouter.post(
  '/:id/notes',
  requireRole(ROLES.STAFF),
  validate(bookingNoteSchema),
  asyncHandler(addNote),
);

bookingRouter.post(
  '/',
  requireRole(ROLES.STAFF),
  validate(createBookingSchema),
  asyncHandler(create),
);
bookingRouter.post(
  '/:id/cancel',
  requireRole(ROLES.STAFF),
  asyncHandler(cancel),
);
bookingRouter.post(
  '/:id/settle',
  requireRole(ROLES.STAFF),
  validate(settleBookingSchema),
  asyncHandler(settle),
);
