import { z } from 'zod';

const classFields = {
  title: z.string().trim().min(1, 'Title is required').max(120, 'Title is too long'),
  description: z
    .string()
    .trim()
    .min(1, 'Description is required')
    .max(2000, 'Description is too long'),
  discipline: z
    .string()
    .trim()
    .min(1, 'Discipline is required')
    .max(80, 'Discipline is too long'),
  defaultDuration: z
    .number()
    .int('Duration must be a whole number of minutes')
    .min(5, 'Duration must be at least 5 minutes')
    .max(480, 'Duration cannot exceed 480 minutes'),
  defaultCapacity: z
    .number()
    .int('Capacity must be a whole number')
    .min(1, 'Capacity must be at least 1')
    .max(1000, 'Capacity cannot exceed 1000'),
};

export const createClassSchema = z.object(classFields).strict();

export const updateClassSchema = z
  .object({
    title: classFields.title.optional(),
    description: classFields.description.optional(),
    discipline: classFields.discipline.optional(),
    defaultDuration: classFields.defaultDuration.optional(),
    defaultCapacity: classFields.defaultCapacity.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Provide at least one field to update',
  });

export const CLASS_FILTERS = ['active', 'archived', 'all'];

export const classFilterSchema = z.enum(CLASS_FILTERS).default('active');
