import { Router } from 'express';
import {
  archive,
  create,
  index,
  restore,
  show,
  update,
} from '../controllers/class.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { ROLES } from '../constants.js';
import { createClassSchema, updateClassSchema } from '../validation/class.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const classRouter = Router();

// Class management is a studio-staff responsibility. Instructors receive
// sessions (with class details attached) through the session endpoints instead.
classRouter.use(requireAuth, requireRole(ROLES.STAFF));

classRouter.get('/', asyncHandler(index));
classRouter.post('/', validate(createClassSchema), asyncHandler(create));
classRouter.get('/:id', asyncHandler(show));
classRouter.patch('/:id', validate(updateClassSchema), asyncHandler(update));
classRouter.post('/:id/archive', asyncHandler(archive));
classRouter.post('/:id/restore', asyncHandler(restore));
