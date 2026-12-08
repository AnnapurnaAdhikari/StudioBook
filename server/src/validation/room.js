import { z } from 'zod';

export const createRoomSchema = z
  .object({
    name: z.string().trim().min(1, 'Room name is required').max(60, 'Room name is too long'),
  })
  .strict();
