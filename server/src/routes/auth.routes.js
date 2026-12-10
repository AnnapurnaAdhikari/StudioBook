import { Router } from 'express';
import {
  googleCallback,
  googleStart,
  login,
  logout,
  me,
  providers,
  registerAccount,
} from '../controllers/auth.controller.js';
import { loginLimiter, registerLimiter } from '../middleware/rateLimit.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { loginSchema, registerSchema } from '../validation/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const authRouter = Router();

authRouter.post('/login', loginLimiter, validate(loginSchema), asyncHandler(login));
authRouter.post(
  '/register',
  registerLimiter,
  validate(registerSchema),
  asyncHandler(registerAccount),
);
authRouter.get('/providers', providers);
authRouter.get('/google', googleStart);
authRouter.get('/google/callback', asyncHandler(googleCallback));
authRouter.get('/me', requireAuth, asyncHandler(me));
authRouter.post('/logout', requireAuth, asyncHandler(logout));
