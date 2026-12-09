import { z } from 'zod';
import { parseDateOnly } from '../utils/dates.js';
import { dateOnly as dateField } from './common.js';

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

// Sunday is 0 and Saturday is 6, matching JavaScript's getUTCDay(). The client
// sends the checked boxes in this range, so both sides speak the same language.
const weekdayField = z
  .array(
    z
      .number()
      .int('Weekday must be a whole number')
      .min(0, 'Weekday must be between 0 (Sunday) and 6 (Saturday)')
      .max(6, 'Weekday must be between 0 (Sunday) and 6 (Saturday)'),
  )
  .min(1, 'Choose at least one weekday')
  .max(7, 'A week has only seven days')
  .refine(
    (days) => new Set(days).size === days.length,
    'Each weekday can only be selected once',
  );

const MAX_RECURRING_DAYS = 366;

// Goal 7: one class, instructor, room and start time repeated on the chosen
// weekdays between two inclusive dates. Duration and capacity override the
// class defaults exactly as a single scheduled session does.
export const recurringSessionSchema = z
  .object({
    classId: z.string().min(1, 'Class is required'),
    startDate: dateField,
    endDate: dateField,
    weekdays: weekdayField,
    startTime: timeField,
    primaryInstructorId: z.string().min(1, 'Primary instructor is required'),
    roomId: z.string().min(1, 'Room is required'),
    duration: durationField.optional(),
    capacity: capacityField.optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    const start = parseDateOnly(value.startDate);
    const end = parseDateOnly(value.endDate);
    if (!start || !end) return;

    if (end < start) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endDate'],
        message: 'End date must be on or after the start date',
      });
      return;
    }

    const spanDays = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
    if (spanDays > MAX_RECURRING_DAYS) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endDate'],
        message: `Choose a date range of ${MAX_RECURRING_DAYS} days or fewer`,
      });
    }
  });
