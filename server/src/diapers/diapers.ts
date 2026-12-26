import {
  diaperOrMarkerSchema,
  diaperSchema,
  type Diaper,
  type DiaperChanges,
  type DiaperOrMarker,
  type DiaperWrite,
} from '@didsheeat/shared';
import { z } from 'zod';

import type { SignedInCaregiver } from '../auth/index.ts';
import { checkBabyIsInHousehold, eraseEntriesOfBaby, type BabyDeletion } from '../babies/index.ts';
import type { Database, Row } from '../ports/index.ts';

export const CHANGES_PER_REPLY = 500;

/** One more than the household's last change. It takes the household's id. */
const NEXT_CHANGE_NUMBER =
  '(SELECT COALESCE(MAX(change_number), 0) + 1 FROM diapers WHERE household_id = ?)';

/** What deleting a diaper sets. A new column that holds contents is set to null here too. */
const ERASURE = `
  is_deleted = 1,
  caregiver_id = NULL,
  occurred_at_ms = NULL,
  utc_offset_mins = NULL,
  note = NULL,
  is_wet = NULL,
  is_dirty = NULL`;

/** SQLite has no booleans. The schema of a marker drops the empty columns. */
function diaperFromRow(row: Row): DiaperOrMarker {
  return diaperOrMarkerSchema.parse({
    ...row,
    is_deleted: row.is_deleted === 1,
    is_wet: row.is_wet === 1,
    is_dirty: row.is_dirty === 1,
  });
}

/** The diaper, or the marker of a deleted one. */
function findDiaper(
  database: Database,
  household_id: string,
  id: string,
): DiaperOrMarker | undefined {
  const row = database.get(
    'SELECT * FROM diapers WHERE household_id = ? AND id = ?',
    ...[household_id, id],
  );
  return row && diaperFromRow(row);
}

/**
 * Creates or replaces a diaper, unless it was deleted or a change as new is there, and returns
 * what is now kept. An edit does not change who logged it. Call it inside a transaction.
 */
export function saveDiaper(
  database: Database,
  { id: caregiver_id, household_id }: SignedInCaregiver,
  id: string,
  diaper: DiaperWrite,
): DiaperOrMarker | undefined {
  const kept = findDiaper(database, household_id, id);
  // Its baby may have been deleted with it, which is no reason to refuse.
  if (kept?.is_deleted) return kept;
  checkBabyIsInHousehold(database, household_id, diaper.baby_id);
  const { baby_id, updated_at_ms, occurred_at_ms, utc_offset_mins, note } = diaper;
  database.run(
    `INSERT INTO diapers
       (household_id, id, baby_id, updated_at_ms, caregiver_id, occurred_at_ms, utc_offset_mins,
        note, is_wet, is_dirty, change_number)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${NEXT_CHANGE_NUMBER})
     ON CONFLICT (household_id, id) DO UPDATE SET
       baby_id = excluded.baby_id,
       updated_at_ms = excluded.updated_at_ms,
       occurred_at_ms = excluded.occurred_at_ms,
       utc_offset_mins = excluded.utc_offset_mins,
       note = excluded.note,
       is_wet = excluded.is_wet,
       is_dirty = excluded.is_dirty,
       change_number = excluded.change_number
     WHERE diapers.is_deleted = 0 AND excluded.updated_at_ms > diapers.updated_at_ms`,
    ...[household_id, id, baby_id, updated_at_ms, caregiver_id, occurred_at_ms, utc_offset_mins],
    ...[note, Number(diaper.is_wet), Number(diaper.is_dirty)],
    household_id,
  );
  return findDiaper(database, household_id, id);
}

/**
 * Erases what a diaper held and leaves a marker, unless it was edited since, and returns what is
 * now kept.
 */
export function deleteDiaper(
  database: Database,
  household_id: string,
  { id, updated_at_ms }: { id: string; updated_at_ms: number },
): DiaperOrMarker | undefined {
  return database.transaction(() => {
    database.run(
      `UPDATE diapers SET
         ${ERASURE},
         updated_at_ms = ?,
         change_number = ${NEXT_CHANGE_NUMBER}
       WHERE household_id = ? AND id = ? AND is_deleted = 0 AND updated_at_ms <= ?`,
      ...[updated_at_ms, household_id, household_id, id, updated_at_ms],
    );
    return findDiaper(database, household_id, id);
  });
}

/** Leaves only the markers of a baby's diapers. Call it inside the transaction that deletes the baby. */
export function deleteDiapersOfBaby(
  database: Database,
  household_id: string,
  deletion: BabyDeletion,
): void {
  eraseEntriesOfBaby(database, household_id, { table: 'diapers', erasure: ERASURE, ...deletion });
}

/** One baby's diapers from the first instant up to, not including, the second. */
export function listDiapers(
  database: Database,
  household_id: string,
  { baby_id, from_ms, until_ms }: { baby_id: string; from_ms: number; until_ms: number },
): Diaper[] {
  checkBabyIsInHousehold(database, household_id, baby_id);
  return database
    .all(
      `SELECT * FROM diapers
       WHERE household_id = ? AND baby_id = ? AND occurred_at_ms >= ? AND occurred_at_ms < ?
         AND is_deleted = 0
       ORDER BY occurred_at_ms, id`,
      ...[household_id, baby_id, from_ms, until_ms],
    )
    .map((row) => diaperSchema.parse(diaperFromRow(row)));
}

const changeNumberSchema = z.object({ change_number: z.int() });

/**
 * The household's diapers and markers changed after the change numbered `since`. The order is the
 * server's own: a device's `updated_at_ms` may be long past when an entry made offline arrives.
 */
export function listDiaperChanges(
  database: Database,
  household_id: string,
  since: number,
): DiaperChanges {
  const rows = database.all(
    `SELECT * FROM diapers WHERE household_id = ? AND change_number > ?
     ORDER BY change_number LIMIT ?`,
    ...[household_id, since, CHANGES_PER_REPLY + 1],
  );
  const sent_rows = rows.slice(0, CHANGES_PER_REPLY);
  const last_row = sent_rows.at(-1);
  return {
    diapers: sent_rows.map(diaperFromRow),
    next_since: last_row ? changeNumberSchema.parse(last_row).change_number : since,
    has_more: rows.length > sent_rows.length,
  };
}
