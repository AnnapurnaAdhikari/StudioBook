import { Router } from 'express';
import {
  create,
  destroy,
  index,
  show,
  update,
} from '../controllers/session.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { ROLES } from '../constants.js';
import { createSessionSchema, updateSessionSchema } from '../validation/session.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const sessionRouter = Router();

// Session scheduling is staff-only for now. Goal 5 adds the instructor-scoped
// read view; instructor accounts still never get write access.
sessionRouter.use(requireAuth, requireRole(ROLES.STAFF));

sessionRouter.get('/', asyncHandler(index));
sessionRouter.post('/', validate(createSessionSchema), asyncHandler(create));
sessionRouter.get('/:id', asyncHandler(show));
sessionRouter.patch('/:id', validate(updateSessionSchema), asyncHandler(update));
sessionRouter.delete('/:id', asyncHandler(destroy));
