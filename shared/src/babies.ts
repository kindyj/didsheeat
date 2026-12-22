import { z } from 'zod';

import { deviceMadeIdSchema, instantMsSchema } from './entries.ts';

/** `PUT /api/babies/:id`, which creates or replaces. */
export const babyWriteSchema = z.object({
  name: z.string().trim().min(1).max(100),
  /** A calendar day, such as `2026-01-31`. */
  date_of_birth: z.iso.date().nullable(),
  /** When the caregiver made this change, by their device. The newest change is the one kept. */
  updated_at_ms: instantMsSchema,
});

/** What the server holds after a `PUT`: this write, or a newer one it kept instead. */
export const babySchema = babyWriteSchema.extend({ id: deviceMadeIdSchema });

/** `GET /api/babies`, the first added first. */
export const babyListSchema = z.object({ babies: z.array(babySchema) });

export type BabyWrite = z.infer<typeof babyWriteSchema>;
export type Baby = z.infer<typeof babySchema>;
export type BabyList = z.infer<typeof babyListSchema>;
