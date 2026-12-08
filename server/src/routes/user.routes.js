import { Router } from 'express';
import { create, index } from '../controllers/user.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { ROLES } from '../constants.js';
import { createUserSchema } from '../validation/user.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const userRouter = Router();

// Account administration is staff-only. This is the first concrete staff-only
// surface and is verified from the backend in the Goal 1 test suite.
userRouter.use(requireAuth, requireRole(ROLES.STAFF));

userRouter.get('/', asyncHandler(index));
userRouter.post('/', validate(createUserSchema), asyncHandler(create));
