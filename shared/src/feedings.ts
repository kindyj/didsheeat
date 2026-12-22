import { z } from 'zod';

import {
  deviceMadeIdSchema,
  durationSecsSchema,
  instantMsSchema,
  noteSchema,
  utcOffsetMinsSchema,
  volumeMlSchema,
} from './entries.ts';

const everyFeeding = {
  baby_id: deviceMadeIdSchema,
  occurred_at_ms: instantMsSchema,
  utc_offset_mins: utcOffsetMinsSchema,
  note: noteSchema.nullable(),
  /** When the caregiver made this change, by their device. The newest change is the one kept. */
  updated_at_ms: instantMsSchema,
};

const breastFeedingSchema = z.object({
  ...everyFeeding,
  method: z.literal('breast'),
  side: z.enum(['left', 'right', 'both']),
  duration_secs: durationSecsSchema,
});

const bottle = { ...everyFeeding, method: z.literal('bottle'), volume_ml: volumeMlSchema };

const bottleFeedingSchema = z.discriminatedUnion('contents', [
  z.object({
    ...bottle,
    contents: z.enum(['breast_milk', 'fortified_breast_milk']),
    is_from_freezer: z.boolean(),
  }),
  z.object({ ...bottle, contents: z.literal('formula'), is_from_freezer: z.literal(false) }),
]);

/** `PUT /api/feedings/:id`, which creates or replaces. */
export const feedingWriteSchema = z.discriminatedUnion('method', [
  breastFeedingSchema,
  bottleFeedingSchema,
]);

export const feedingSchema = z.intersection(
  feedingWriteSchema,
  z.object({
    id: deviceMadeIdSchema,
    is_deleted: z.literal(false),
    /** Who logged it. Null once they delete their account; they may also have left the household. */
    caregiver_id: z.uuid().nullable(),
  }),
);

/** The marker that stays when a feeding is deleted, so that other devices delete it too. */
export const deletedFeedingSchema = z.object({
  id: deviceMadeIdSchema,
  is_deleted: z.literal(true),
  baby_id: deviceMadeIdSchema,
  updated_at_ms: instantMsSchema,
});

/** What the server holds after a `PUT` or `DELETE`: this write, or the one it kept instead. */
export const feedingOrMarkerSchema = z.union([feedingSchema, deletedFeedingSchema]);

/** `GET /api/feedings`, the earliest first. */
export const feedingListSchema = z.object({ feedings: z.array(feedingSchema) });

/** `GET /api/feedings/changes`, in the order the server received them. */
export const feedingChangesSchema = z.object({
  feedings: z.array(feedingOrMarkerSchema),
  /** The `since` of the next read. */
  next_since: z.int().nonnegative(),
  has_more: z.boolean(),
});

export type FeedingWrite = z.infer<typeof feedingWriteSchema>;
export type Feeding = z.infer<typeof feedingSchema>;
export type FeedingOrMarker = z.infer<typeof feedingOrMarkerSchema>;
export type FeedingList = z.infer<typeof feedingListSchema>;
export type FeedingChanges = z.infer<typeof feedingChangesSchema>;
