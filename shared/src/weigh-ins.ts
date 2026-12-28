import { z } from 'zod';

import {
  deviceMadeIdSchema,
  entryMarkerSchema,
  everyChangesReply,
  everyEntry,
  savedEntrySchema,
} from './entries.ts';

/** `PUT /api/weigh-ins/:id`, which creates or replaces. */
export const weighInWriteSchema = z.object({
  ...everyEntry,
  baby_id: deviceMadeIdSchema,
  weight_grams: z.int().min(200).max(50_000),
  /** Null when nobody said, as for a weigh-in saved before it was asked. */
  is_clothed: z.boolean().nullable(),
});

export const weighInSchema = z.intersection(
  weighInWriteSchema,
  savedEntrySchema.extend({
    /**
     * The share of babies of the same sex and age that weigh less, by the World Health Organization's
     * Child Growth Standards. It is worked out for each reply, so it follows a change of the baby's
     * dates or sex, which is no change of the weigh-in. Null without a date of birth or a sex, or at
     * an age it is not compared at.
     */
    weight_percentile: z.number().min(0).max(100).nullable(),
    /** Whether the percentile goes by corrected age: the age since the due date. */
    is_age_corrected: z.boolean(),
  }),
);

const deletedWeighInSchema = entryMarkerSchema.extend({ baby_id: deviceMadeIdSchema });

/** What the server holds after a `PUT` or `DELETE`: this write, or the one it kept instead. */
export const weighInOrMarkerSchema = z.union([weighInSchema, deletedWeighInSchema]);

/** `GET /api/weigh-ins`, the earliest first. */
export const weighInListSchema = z.object({ weigh_ins: z.array(weighInSchema) });

/** `GET /api/weigh-ins/changes`, in the order the server received them. */
export const weighInChangesSchema = z.object({
  weigh_ins: z.array(weighInOrMarkerSchema),
  ...everyChangesReply,
});

export type WeighInWrite = z.infer<typeof weighInWriteSchema>;
export type WeighIn = z.infer<typeof weighInSchema>;
export type WeighInOrMarker = z.infer<typeof weighInOrMarkerSchema>;
export type WeighInList = z.infer<typeof weighInListSchema>;
export type WeighInChanges = z.infer<typeof weighInChangesSchema>;
