import { z } from 'zod';

/** An id made on the device. Lower-cased, because an iPhone writes a UUID in capitals. */
export const deviceMadeIdSchema = z.uuid().toLowerCase();

/** A UTC instant since 2000. The server also refuses one more than a day ahead of its clock. */
export const instantMsSchema = z.int().min(Date.UTC(2000, 0, 1));

export const LONGEST_DURATION_SECS = 24 * 60 * 60;
export const durationSecsSchema = z.int().nonnegative().max(LONGEST_DURATION_SECS);

export const LARGEST_VOLUME_ML = 2000;
export const volumeMlSchema = z.int().positive().max(LARGEST_VOLUME_ML);

/** One line of text, trimmed, with no control characters. */
export function textSchema(longest: number) {
  return z
    .string()
    .trim()
    .min(1)
    .max(longest)
    .regex(/^\P{Cc}*$/u, 'Must not contain line breaks or other control characters');
}

/** Minutes ahead of UTC: -300 in New York in winter. `Date.getTimezoneOffset()` has the other sign. */
export const utcOffsetMinsSchema = z
  .int()
  .min(-12 * 60)
  .max(14 * 60);

export const noteSchema = textSchema(1000);

/** What a caregiver sends about any entry. An entry about a baby adds `baby_id`. */
export const everyEntry = {
  occurred_at_ms: instantMsSchema,
  utc_offset_mins: utcOffsetMinsSchema,
  note: noteSchema.nullable(),
  /** When the caregiver made this change, by their device. The newest change is the one kept. */
  updated_at_ms: instantMsSchema,
};

/** What the server adds to an entry. */
export const savedEntrySchema = z.object({
  id: deviceMadeIdSchema,
  is_deleted: z.literal(false),
  /** Who logged it. Null once they delete their account; they may also have left the household. */
  caregiver_id: z.uuid().nullable(),
});

/**
 * The marker that stays when an entry or a baby is deleted, so that other devices delete it too. The
 * marker of an entry about a baby adds `baby_id`.
 */
export const entryMarkerSchema = z.object({
  id: deviceMadeIdSchema,
  is_deleted: z.literal(true),
  updated_at_ms: instantMsSchema,
});

/** What a catch-up reply says besides the entries or babies, which come in the order the server got them. */
export const everyChangesReply = {
  /** The `since` of the next read of the same kind of entry. */
  next_since: z.int().nonnegative(),
  has_more: z.boolean(),
};

/** The path of a route about one baby, entry or timer. */
export const idPathSchema = z.object({ id: deviceMadeIdSchema });

const wholeNumberTextSchema = z.string().regex(/^\d+$/).transform(Number).pipe(z.int());

/** The query of a `DELETE` of an entry or a baby: when the caregiver deleted it. */
export const entryDeletionQuerySchema = z.object({ updated_at_ms: wholeNumberTextSchema });

/** The query of a list of the household's entries: from the first instant up to, not including, the second. */
export const householdRangeQuerySchema = z.object({
  from_ms: wholeNumberTextSchema,
  until_ms: wholeNumberTextSchema,
});

/** The same for one baby's entries. */
export const entryRangeQuerySchema = householdRangeQuerySchema.extend({
  baby_id: deviceMadeIdSchema,
});

/**
 * The query of a catch-up read. `since` is the `next_since` of the reply before, or 0 to read
 * everything. It counts changes to one kind of entry, or to babies, in one household, so each has its
 * own, and a caregiver who joins another household starts at 0.
 */
export const entryChangesQuerySchema = z.object({ since: wholeNumberTextSchema });
