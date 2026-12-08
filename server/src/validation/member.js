import { z } from 'zod';
import { dateOnly } from './common.js';

const memberFields = {
  name: z.string().trim().min(1, 'Name is required').max(120, 'Name is too long'),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Enter a valid email address')
    .max(254, 'Email is too long'),
  membershipExpiry: dateOnly,
};

export const createMemberSchema = z.object(memberFields).strict();

export const updateMemberSchema = z
  .object({
    name: memberFields.name.optional(),
    email: memberFields.email.optional(),
    membershipExpiry: memberFields.membershipExpiry.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Provide at least one field to update',
  });
