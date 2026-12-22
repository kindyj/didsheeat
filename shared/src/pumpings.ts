import { z } from 'zod';

import {
  durationSecsSchema,
  entryMarkerSchema,
  everyChangesReply,
  everyEntry,
  LARGEST_VOLUME_ML,
  savedEntrySchema,
} from './entries.ts';

/** Null when nobody measured that side, as when a timer has only just stopped. */
const sideVolumeMlSchema = z.int().nonnegative().max(LARGEST_VOLUME_ML).nullable();

/** `PUT /api/pumpings/:id`, which creates or replaces. */
export const pumpingWriteSchema = z
  .object({
    ...everyEntry,
    left_volume_ml: sideVolumeMlSchema,
    right_volume_ml: sideVolumeMlSchema,
    /** How much of the milk was put in the freezer. Null when none was. */
    frozen_volume_ml: z.int().positive().nullable(),
    duration_secs: durationSecsSchema,
  })
  .refine(
    ({ left_volume_ml, right_volume_ml, frozen_volume_ml }) =>
      (frozen_volume_ml ?? 0) <= (left_volume_ml ?? 0) + (right_volume_ml ?? 0),
    'Must not freeze more than was pumped',
  );

export const pumpingSchema = z.intersection(pumpingWriteSchema, savedEntrySchema);

/** What the server holds after a `PUT` or `DELETE`: this write, or the one it kept instead. */
export const pumpingOrMarkerSchema = z.union([pumpingSchema, entryMarkerSchema]);

/** `GET /api/pumpings`, the earliest first. */
export const pumpingListSchema = z.object({ pumpings: z.array(pumpingSchema) });

/** `GET /api/pumpings/changes`, in the order the server received them. */
export const pumpingChangesSchema = z.object({
  pumpings: z.array(pumpingOrMarkerSchema),
  ...everyChangesReply,
});

export type PumpingWrite = z.infer<typeof pumpingWriteSchema>;
export type Pumping = z.infer<typeof pumpingSchema>;
export type PumpingOrMarker = z.infer<typeof pumpingOrMarkerSchema>;
export type PumpingList = z.infer<typeof pumpingListSchema>;
export type PumpingChanges = z.infer<typeof pumpingChangesSchema>;
