import { Router } from 'express';
import { dismissMembership, memberships } from '../controllers/alert.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { ROLES } from '../constants.js';
import { dismissMembershipAlertSchema } from '../validation/alert.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const alertRouter = Router();

// Alerts expose the member directory's expiry data and lead to a staff action,
// so both reading and dismissing are staff-only.
alertRouter.use(requireAuth, requireRole(ROLES.STAFF));

alertRouter.get('/memberships', asyncHandler(memberships));
alertRouter.post(
  '/memberships/:memberId/dismiss',
  validate(dismissMembershipAlertSchema),
  asyncHandler(dismissMembership),
);
