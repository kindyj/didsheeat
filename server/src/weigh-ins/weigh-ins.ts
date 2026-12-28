import {
  babySchema,
  weighInOrMarkerSchema,
  weighInSchema,
  type WeighIn,
  type WeighInChanges,
  type WeighInOrMarker,
  type WeighInWrite,
} from '@didsheeat/shared';
import { z } from 'zod';

import type { SignedInCaregiver } from '../auth/index.ts';
import { checkBabyIsInHousehold, eraseEntriesOfBaby, type BabyDeletion } from '../babies/index.ts';
import type { Database, Row } from '../ports/index.ts';
import { comparedAge } from './weight-for-age/compared-age.ts';
import { weightPercentile } from './weight-for-age/percentile.ts';

export const CHANGES_PER_REPLY = 500;

/** One more than the household's last change. It takes the household's id. */
const NEXT_CHANGE_NUMBER =
  '(SELECT COALESCE(MAX(change_number), 0) + 1 FROM weigh_ins WHERE household_id = ?)';

/** What deleting a weigh-in sets. A new column that holds contents is set to null here too. */
const ERASURE = `
  is_deleted = 1,
  caregiver_id = NULL,
  occurred_at_ms = NULL,
  utc_offset_mins = NULL,
  note = NULL,
  weight_grams = NULL,
  is_clothed = NULL`;

/** Weigh-ins, each with what its percentile needs to know of its baby. */
const SELECT_WEIGH_INS = `
  SELECT weigh_ins.*, babies.date_of_birth, babies.due_date, babies.sex
  FROM weigh_ins
  JOIN babies ON babies.household_id = weigh_ins.household_id AND babies.id = weigh_ins.baby_id`;

const DAY_MS = 24 * 60 * 60 * 1000;

const weighedSchema = z.object({
  weight_grams: z.int(),
  occurred_at_ms: z.int(),
  utc_offset_mins: z.int(),
  ...babySchema.pick({ date_of_birth: true, due_date: true, sex: true }).shape,
});

/** The baby's age is counted by the day it was on the device that logged the weigh-in. */
function comparisonFromRow(row: Row): Pick<WeighIn, 'weight_percentile' | 'is_age_corrected'> {
  const weighed = weighedSchema.parse(row);
  const { weight_grams, occurred_at_ms, utc_offset_mins, date_of_birth, due_date, sex } = weighed;
  const none = { weight_percentile: null, is_age_corrected: false };
  if (date_of_birth === null || sex === null) return none;
  const day_number = Math.floor((occurred_at_ms + utc_offset_mins * 60_000) / DAY_MS);
  const compared = comparedAge({ day_number, date_of_birth, due_date });
  if (!compared) return none;
  const { age_days, is_age_corrected } = compared;
  const weight_percentile = weightPercentile({ sex, age_days, weight_grams });
  return weight_percentile === null ? none : { weight_percentile, is_age_corrected };
}

/** SQLite has no booleans. The schema of a marker drops the empty columns. */
function weighInFromRow(row: Row): WeighInOrMarker {
  return weighInOrMarkerSchema.parse({
    ...row,
    is_deleted: row.is_deleted === 1,
    is_clothed: row.is_clothed === null ? null : row.is_clothed === 1,
    ...(row.is_deleted === 0 && comparisonFromRow(row)),
  });
}

/** The weigh-in, or the marker of a deleted one. */
function findWeighIn(
  database: Database,
  household_id: string,
  id: string,
): WeighInOrMarker | undefined {
  const row = database.get(
    `${SELECT_WEIGH_INS} WHERE weigh_ins.household_id = ? AND weigh_ins.id = ?`,
    ...[household_id, id],
  );
  return row && weighInFromRow(row);
}

/**
 * Creates or replaces a weigh-in, unless it was deleted or a change as new is there, and returns
 * what is now kept. An edit does not change who logged it. Call it inside a transaction.
 */
export function saveWeighIn(
  database: Database,
  { id: caregiver_id, household_id }: SignedInCaregiver,
  id: string,
  weigh_in: WeighInWrite,
): WeighInOrMarker | undefined {
  const kept = findWeighIn(database, household_id, id);
  // Its baby may have been deleted with it, which is no reason to refuse.
  if (kept?.is_deleted) return kept;
  checkBabyIsInHousehold(database, household_id, weigh_in.baby_id);
  const { baby_id, updated_at_ms, occurred_at_ms, utc_offset_mins } = weigh_in;
  const { note, weight_grams, is_clothed } = weigh_in;
  database.run(
    `INSERT INTO weigh_ins
       (household_id, id, baby_id, updated_at_ms, caregiver_id, occurred_at_ms, utc_offset_mins,
        note, weight_grams, is_clothed, change_number)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${NEXT_CHANGE_NUMBER})
     ON CONFLICT (household_id, id) DO UPDATE SET
       baby_id = excluded.baby_id,
       updated_at_ms = excluded.updated_at_ms,
       occurred_at_ms = excluded.occurred_at_ms,
       utc_offset_mins = excluded.utc_offset_mins,
       note = excluded.note,
       weight_grams = excluded.weight_grams,
       is_clothed = excluded.is_clothed,
       change_number = excluded.change_number
     WHERE weigh_ins.is_deleted = 0 AND excluded.updated_at_ms > weigh_ins.updated_at_ms`,
    ...[household_id, id, baby_id, updated_at_ms, caregiver_id, occurred_at_ms, utc_offset_mins],
    ...[note, weight_grams, is_clothed === null ? null : Number(is_clothed)],
    household_id,
  );
  return findWeighIn(database, household_id, id);
}

/**
 * Erases what a weigh-in held and leaves a marker, unless it was edited since, and returns what is
 * now kept.
 */
export function deleteWeighIn(
  database: Database,
  household_id: string,
  { id, updated_at_ms }: { id: string; updated_at_ms: number },
): WeighInOrMarker | undefined {
  return database.transaction(() => {
    database.run(
      `UPDATE weigh_ins SET
         ${ERASURE},
         updated_at_ms = ?,
         change_number = ${NEXT_CHANGE_NUMBER}
       WHERE household_id = ? AND id = ? AND is_deleted = 0 AND updated_at_ms <= ?`,
      ...[updated_at_ms, household_id, household_id, id, updated_at_ms],
    );
    return findWeighIn(database, household_id, id);
  });
}

/** Leaves only the markers of a baby's weigh-ins. Call it inside the transaction that deletes the baby. */
export function deleteWeighInsOfBaby(
  database: Database,
  household_id: string,
  deletion: BabyDeletion,
): void {
  eraseEntriesOfBaby(database, household_id, { table: 'weigh_ins', erasure: ERASURE, ...deletion });
}

/** One baby's weigh-ins from the first instant up to, not including, the second. */
export function listWeighIns(
  database: Database,
  household_id: string,
  { baby_id, from_ms, until_ms }: { baby_id: string; from_ms: number; until_ms: number },
): WeighIn[] {
  checkBabyIsInHousehold(database, household_id, baby_id);
  return database
    .all(
      `${SELECT_WEIGH_INS}
       WHERE weigh_ins.household_id = ? AND weigh_ins.baby_id = ?
         AND weigh_ins.occurred_at_ms >= ? AND weigh_ins.occurred_at_ms < ?
         AND weigh_ins.is_deleted = 0
       ORDER BY weigh_ins.occurred_at_ms, weigh_ins.id`,
      ...[household_id, baby_id, from_ms, until_ms],
    )
    .map((row) => weighInSchema.parse(weighInFromRow(row)));
}

const changeNumberSchema = z.object({ change_number: z.int() });

/**
 * The household's weigh-ins and markers changed after the change numbered `since`. The order is the
 * server's own: a device's `updated_at_ms` may be long past when an entry made offline arrives.
 */
export function listWeighInChanges(
  database: Database,
  household_id: string,
  since: number,
): WeighInChanges {
  const rows = database.all(
    `${SELECT_WEIGH_INS}
     WHERE weigh_ins.household_id = ? AND weigh_ins.change_number > ?
     ORDER BY weigh_ins.change_number LIMIT ?`,
    ...[household_id, since, CHANGES_PER_REPLY + 1],
  );
  const sent_rows = rows.slice(0, CHANGES_PER_REPLY);
  const last_row = sent_rows.at(-1);
  return {
    weigh_ins: sent_rows.map(weighInFromRow),
    next_since: last_row ? changeNumberSchema.parse(last_row).change_number : since,
    has_more: rows.length > sent_rows.length,
  };
}
