import { z } from 'zod';
import { ROLES } from '../constants.js';

export const createUserSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password is too long'),
  role: z.enum([ROLES.STAFF, ROLES.INSTRUCTOR], {
    errorMap: () => ({ message: 'Role must be STAFF or INSTRUCTOR' }),
  }),
});
