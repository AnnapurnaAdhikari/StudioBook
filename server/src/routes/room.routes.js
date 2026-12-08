import { Router } from 'express';
import { create, index } from '../controllers/room.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { ROLES } from '../constants.js';
import { createRoomSchema } from '../validation/room.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const roomRouter = Router();

roomRouter.use(requireAuth, requireRole(ROLES.STAFF));

roomRouter.get('/', asyncHandler(index));
roomRouter.post('/', validate(createRoomSchema), asyncHandler(create));
