import { Router } from 'express';
import {
  addCoInstructorToSession,
  attendanceCsv,
  create,
  destroy,
  generateRecurring,
  index,
  mine,
  removeCoInstructorFromSession,
  show,
  update,
} from '../controllers/session.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { ROLES } from '../constants.js';
import {
  createSessionSchema,
  recurringSessionSchema,
  updateSessionSchema,
} from '../validation/session.js';
import { coInstructorSchema } from '../validation/sessionInstructor.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const sessionRouter = Router();

// The one instructor-scoped read. It must be declared before the staff guard
// below, and it derives the instructor from the token rather than the query.
sessionRouter.get(
  '/mine',
  requireAuth,
  requireRole(ROLES.INSTRUCTOR),
  asyncHandler(mine),
);

// Scheduling and co-instructor management is staff-only. Instructors never get
// write access to a session.
sessionRouter.use(requireAuth, requireRole(ROLES.STAFF));

sessionRouter.get('/', asyncHandler(index));
sessionRouter.post('/', validate(createSessionSchema), asyncHandler(create));
sessionRouter.post(
  '/recurring',
  validate(recurringSessionSchema),
  asyncHandler(generateRecurring),
);
sessionRouter.get('/:id/attendance.csv', asyncHandler(attendanceCsv));
sessionRouter.get('/:id', asyncHandler(show));
sessionRouter.patch('/:id', validate(updateSessionSchema), asyncHandler(update));
sessionRouter.delete('/:id', asyncHandler(destroy));
sessionRouter.post(
  '/:id/co-instructors',
  validate(coInstructorSchema),
  asyncHandler(addCoInstructorToSession),
);
sessionRouter.delete(
  '/:id/co-instructors/:instructorId',
  asyncHandler(removeCoInstructorFromSession),
);
