import { z } from 'zod';

import {
  deviceMadeIdSchema,
  durationSecsSchema,
  entryMarkerSchema,
  everyChangesReply,
  everyEntry,
  savedEntrySchema,
  volumeMlSchema,
} from './entries.ts';

const everyFeeding = { ...everyEntry, baby_id: deviceMadeIdSchema };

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

/**
 * The server adds the household's recipe at the time to a bottle of fortified breast milk, so that a
 * later change of the recipe does not change the bottle. Null for any other feeding, and for a
 * bottle saved before there was a recipe.
 */
export const feedingSchema = z.intersection(
  feedingWriteSchema,
  savedEntrySchema.extend({
    recipe_milk_volume_ml: volumeMlSchema.nullable(),
    recipe_formula_scoops: z.int().positive().nullable(),
  }),
);

const deletedFeedingSchema = entryMarkerSchema.extend({ baby_id: deviceMadeIdSchema });

/** What the server holds after a `PUT` or `DELETE`: this write, or the one it kept instead. */
export const feedingOrMarkerSchema = z.union([feedingSchema, deletedFeedingSchema]);

/** `GET /api/feedings`, the earliest first. */
export const feedingListSchema = z.object({ feedings: z.array(feedingSchema) });

/** `GET /api/feedings/changes`, in the order the server received them. */
export const feedingChangesSchema = z.object({
  feedings: z.array(feedingOrMarkerSchema),
  ...everyChangesReply,
});

export type FeedingWrite = z.infer<typeof feedingWriteSchema>;
export type Feeding = z.infer<typeof feedingSchema>;
export type FeedingOrMarker = z.infer<typeof feedingOrMarkerSchema>;
export type FeedingList = z.infer<typeof feedingListSchema>;
export type FeedingChanges = z.infer<typeof feedingChangesSchema>;
