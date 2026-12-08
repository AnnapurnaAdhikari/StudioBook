import { Router } from 'express';
import {
  cancel,
  create,
  index,
  settle,
} from '../controllers/booking.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { ROLES } from '../constants.js';
import {
  createBookingSchema,
  settleBookingSchema,
} from '../validation/booking.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const bookingRouter = Router();

// Goal 5 introduces the instructor-scoped read list (sessions where they teach).
// For now bookings are managed by staff only; instructors can never mutate them.
bookingRouter.use(requireAuth, requireRole(ROLES.STAFF));

bookingRouter.get('/', asyncHandler(index));
bookingRouter.post('/', validate(createBookingSchema), asyncHandler(create));
bookingRouter.post('/:id/cancel', asyncHandler(cancel));
bookingRouter.post('/:id/settle', validate(settleBookingSchema), asyncHandler(settle));
