import { z } from 'zod';

/** An id made on the device. Lower-cased, because an iPhone writes a UUID in capitals. */
export const deviceMadeIdSchema = z.uuid().toLowerCase();

/** A UTC instant. */
export const instantMsSchema = z.int().nonnegative();

/** Minutes ahead of UTC: -300 in New York in winter. `Date.getTimezoneOffset()` has the other sign. */
export const utcOffsetMinsSchema = z
  .int()
  .min(-12 * 60)
  .max(14 * 60);

export const noteSchema = z.string().trim().min(1).max(1000);

/** The path of a route about one baby, entry or timer. */
export const idPathSchema = z.object({ id: deviceMadeIdSchema });

const wholeNumberTextSchema = z.string().regex(/^\d+$/).transform(Number).pipe(z.int());

/** The query of a `DELETE` of an entry: when the caregiver deleted it. */
export const entryDeletionQuerySchema = z.object({ updated_at_ms: wholeNumberTextSchema });

/** The query of a list of one baby's entries: from the first instant up to, not including, the second. */
export const entryRangeQuerySchema = z.object({
  baby_id: deviceMadeIdSchema,
  from_ms: wholeNumberTextSchema,
  until_ms: wholeNumberTextSchema,
});

/**
 * The query of a catch-up read. `since` is the `next_since` of the reply before, or 0 to read
 * everything. It counts changes in one household, so a caregiver who joins another starts at 0.
 */
export const entryChangesQuerySchema = z.object({ since: wholeNumberTextSchema });
