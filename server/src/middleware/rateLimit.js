import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

// Limits password guessing. Disabled (very high ceiling) under test so the test
// suite can exercise bad-credential paths repeatedly.
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.NODE_ENV === 'test' ? 10_000 : 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    error: {
      message: 'Too many sign-in attempts. Please try again later.',
      code: 'RATE_LIMITED',
    },
  },
});

// Account creation is cheaper to abuse than login (it writes rows), so it has
// its own ceiling. The test environment keeps the same high ceiling as login.
export const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: env.NODE_ENV === 'test' ? 10_000 : 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    error: {
      message: 'Too many sign-up attempts. Please try again later.',
      code: 'RATE_LIMITED',
    },
  },
});
