import { z } from 'zod';

export const coInstructorSchema = z
  .object({
    instructorId: z.string().min(1, 'Choose an instructor'),
  })
  .strict();
