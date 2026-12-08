import { Router } from 'express';
import { create, index, show, update } from '../controllers/member.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { ROLES } from '../constants.js';
import { createMemberSchema, updateMemberSchema } from '../validation/member.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const memberRouter = Router();

// Members are studio records managed by staff. Instructors see the members who
// attend their sessions through booking lists in Goal 5, not this directory.
memberRouter.use(requireAuth, requireRole(ROLES.STAFF));

memberRouter.get('/', asyncHandler(index));
memberRouter.post('/', validate(createMemberSchema), asyncHandler(create));
memberRouter.get('/:id', asyncHandler(show));
memberRouter.patch('/:id', validate(updateMemberSchema), asyncHandler(update));
