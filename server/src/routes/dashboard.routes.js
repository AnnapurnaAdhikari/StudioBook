import { Router } from 'express';
import { show } from '../controllers/dashboard.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const dashboardRouter = Router();

// Both roles get a dashboard. The service scopes an instructor to the sessions
// they lead or co-teach, so the route itself only requires authentication.
dashboardRouter.get('/', requireAuth, asyncHandler(show));
