import { z } from 'zod';

import {
  deviceMadeIdSchema,
  entryMarkerSchema,
  everyChangesReply,
  instantMsSchema,
  textSchema,
} from './entries.ts';

/** `PUT /api/babies/:id`, which creates or replaces. */
export const babyWriteSchema = z.object({
  name: textSchema(100),
  /** A calendar day, such as `2026-01-31`. */
  date_of_birth: z.iso.date().nullable(),
  /** The calendar day the baby was expected, at 40 weeks. One born early is compared by it. */
  due_date: z.iso.date().nullable(),
  /** Which growth standard a weight is compared with. Null when nobody said. */
  sex: z.enum(['female', 'male']).nullable(),
  /** When the caregiver made this change, by their device. The newest change is the one kept. */
  updated_at_ms: instantMsSchema,
});

export const babySchema = babyWriteSchema.extend({
  id: deviceMadeIdSchema,
  is_deleted: z.literal(false),
});

/** What the server holds after a `PUT` or `DELETE`: this write, or the one it kept instead. */
export const babyOrMarkerSchema = z.union([babySchema, entryMarkerSchema]);

/** `GET /api/babies`, the first added first. */
export const babyListSchema = z.object({ babies: z.array(babySchema) });

/** `GET /api/babies/changes`, in the order the server received them. */
export const babyChangesSchema = z.object({
  babies: z.array(babyOrMarkerSchema),
  ...everyChangesReply,
});

export type BabyWrite = z.infer<typeof babyWriteSchema>;
export type Baby = z.infer<typeof babySchema>;
export type BabyOrMarker = z.infer<typeof babyOrMarkerSchema>;
export type BabyList = z.infer<typeof babyListSchema>;
export type BabyChanges = z.infer<typeof babyChangesSchema>;
