import { z } from 'zod';

import {
  deviceMadeIdSchema,
  entryMarkerSchema,
  everyChangesReply,
  everyEntry,
  savedEntrySchema,
} from './entries.ts';

/** `PUT /api/diapers/:id`, which creates or replaces. */
export const diaperWriteSchema = z
  .object({
    ...everyEntry,
    baby_id: deviceMadeIdSchema,
    is_wet: z.boolean(),
    is_dirty: z.boolean(),
  })
  .refine(({ is_wet, is_dirty }) => is_wet || is_dirty, 'Must be wet, dirty or both');

export const diaperSchema = z.intersection(diaperWriteSchema, savedEntrySchema);

const deletedDiaperSchema = entryMarkerSchema.extend({ baby_id: deviceMadeIdSchema });

/** What the server holds after a `PUT` or `DELETE`: this write, or the one it kept instead. */
export const diaperOrMarkerSchema = z.union([diaperSchema, deletedDiaperSchema]);

/** `GET /api/diapers`, the earliest first. */
export const diaperListSchema = z.object({ diapers: z.array(diaperSchema) });

/** `GET /api/diapers/changes`, in the order the server received them. */
export const diaperChangesSchema = z.object({
  diapers: z.array(diaperOrMarkerSchema),
  ...everyChangesReply,
});

export type DiaperWrite = z.infer<typeof diaperWriteSchema>;
export type Diaper = z.infer<typeof diaperSchema>;
export type DiaperOrMarker = z.infer<typeof diaperOrMarkerSchema>;
export type DiaperList = z.infer<typeof diaperListSchema>;
export type DiaperChanges = z.infer<typeof diaperChangesSchema>;
