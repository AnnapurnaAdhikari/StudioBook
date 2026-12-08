import { z } from 'zod';
import { parseDateOnly } from '../utils/dates.js';

const dateField = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
  .refine((value) => parseDateOnly(value) !== null, 'That date does not exist');

const timeField = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Start time must be HH:mm in 24-hour time');

const durationField = z
  .number()
  .int('Duration must be a whole number of minutes')
  .min(5, 'Duration must be at least 5 minutes')
  .max(480, 'Duration cannot exceed 480 minutes');

const capacityField = z
  .number()
  .int('Capacity must be a whole number')
  .min(1, 'Capacity must be at least 1')
  .max(1000, 'Capacity cannot exceed 1000');

export const createSessionSchema = z
  .object({
    classId: z.string().min(1, 'Class is required'),
    date: dateField,
    startTime: timeField,
    primaryInstructorId: z.string().min(1, 'Primary instructor is required'),
    roomId: z.string().min(1, 'Room is required'),
    // Omitted values fall back to the class defaults.
    duration: durationField.optional(),
    capacity: capacityField.optional(),
  })
  .strict();

export const updateSessionSchema = z
  .object({
    date: dateField.optional(),
    startTime: timeField.optional(),
    primaryInstructorId: z.string().min(1).optional(),
    roomId: z.string().min(1).optional(),
    duration: durationField.optional(),
    capacity: capacityField.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Provide at least one field to update',
  });

export const sessionFilterSchema = z
  .object({
    classId: z.string().min(1).optional(),
    from: dateField.optional(),
    to: dateField.optional(),
  })
  .strict();
