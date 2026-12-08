import { z } from 'zod';
import { parseDateOnly } from '../utils/dates.js';

// Shared by any endpoint that takes a calendar date. Accepts only real dates in
// YYYY-MM-DD form; the service converts them to midnight UTC.
export const dateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
  .refine((value) => parseDateOnly(value) !== null, 'That date does not exist');
