import {
  pumpingOrMarkerSchema,
  pumpingSchema,
  type Pumping,
  type PumpingChanges,
  type PumpingOrMarker,
  type PumpingWrite,
} from '@didsheeat/shared';
import { z } from 'zod';

import type { SignedInCaregiver } from '../auth/index.ts';
import type { Database, Row } from '../ports/index.ts';

export const CHANGES_PER_REPLY = 500;

/** One more than the household's last change. It takes the household's id. */
const NEXT_CHANGE_NUMBER =
  '(SELECT COALESCE(MAX(change_number), 0) + 1 FROM pumpings WHERE household_id = ?)';

/** SQLite has no booleans. The schema of a marker drops the empty columns. */
function pumpingFromRow(row: Row): PumpingOrMarker {
  return pumpingOrMarkerSchema.parse({ ...row, is_deleted: row.is_deleted === 1 });
}

/** The pumping, or the marker of a deleted one. */
export function findPumping(
  database: Database,
  household_id: string,
  id: string,
): PumpingOrMarker | undefined {
  const row = database.get(
    'SELECT * FROM pumpings WHERE household_id = ? AND id = ?',
    ...[household_id, id],
  );
  return row && pumpingFromRow(row);
}

/**
 * Creates or replaces a pumping, unless it was deleted or a change as new is there, and returns
 * what is now kept. An edit does not change who logged it. Call it inside a transaction.
 */
export function savePumping(
  database: Database,
  { id: caregiver_id, household_id }: SignedInCaregiver,
  id: string,
  pumping: PumpingWrite,
): PumpingOrMarker | undefined {
  const {
    updated_at_ms,
    occurred_at_ms,
    utc_offset_mins,
    note,
    left_volume_ml,
    right_volume_ml,
    frozen_volume_ml,
    duration_secs,
  } = pumping;
  database.run(
    `INSERT INTO pumpings
       (household_id, id, updated_at_ms, caregiver_id, occurred_at_ms, utc_offset_mins,
        note, left_volume_ml, right_volume_ml, frozen_volume_ml, duration_secs, change_number)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${NEXT_CHANGE_NUMBER})
     ON CONFLICT (household_id, id) DO UPDATE SET
       updated_at_ms = excluded.updated_at_ms,
       occurred_at_ms = excluded.occurred_at_ms,
       utc_offset_mins = excluded.utc_offset_mins,
       note = excluded.note,
       left_volume_ml = excluded.left_volume_ml,
       right_volume_ml = excluded.right_volume_ml,
       frozen_volume_ml = excluded.frozen_volume_ml,
       duration_secs = excluded.duration_secs,
       change_number = excluded.change_number
     WHERE pumpings.is_deleted = 0 AND excluded.updated_at_ms > pumpings.updated_at_ms`,
    ...[household_id, id, updated_at_ms, caregiver_id, occurred_at_ms, utc_offset_mins, note],
    ...[left_volume_ml, right_volume_ml, frozen_volume_ml, duration_secs],
    household_id,
  );
  return findPumping(database, household_id, id);
}

/**
 * Erases what a pumping held and leaves a marker, unless it was edited since, and returns what is
 * now kept. A new column that holds contents is set to null here too.
 */
export function deletePumping(
  database: Database,
  household_id: string,
  { id, updated_at_ms }: { id: string; updated_at_ms: number },
): PumpingOrMarker | undefined {
  return database.transaction(() => {
    database.run(
      `UPDATE pumpings SET
         is_deleted = 1,
         updated_at_ms = ?,
         change_number = ${NEXT_CHANGE_NUMBER},
         caregiver_id = NULL,
         occurred_at_ms = NULL,
         utc_offset_mins = NULL,
         note = NULL,
         left_volume_ml = NULL,
         right_volume_ml = NULL,
         frozen_volume_ml = NULL,
         duration_secs = NULL
       WHERE household_id = ? AND id = ? AND is_deleted = 0 AND updated_at_ms <= ?`,
      ...[updated_at_ms, household_id, household_id, id, updated_at_ms],
    );
    return findPumping(database, household_id, id);
  });
}

/** The household's pumpings from the first instant up to, not including, the second. */
export function listPumpings(
  database: Database,
  household_id: string,
  { from_ms, until_ms }: { from_ms: number; until_ms: number },
): Pumping[] {
  return database
    .all(
      `SELECT * FROM pumpings
       WHERE household_id = ? AND occurred_at_ms >= ? AND occurred_at_ms < ?
         AND is_deleted = 0
       ORDER BY occurred_at_ms, id`,
      ...[household_id, from_ms, until_ms],
    )
    .map((row) => pumpingSchema.parse(pumpingFromRow(row)));
}

const changeNumberSchema = z.object({ change_number: z.int() });

/**
 * The household's pumpings and markers changed after the change numbered `since`. The order is the
 * server's own: a device's `updated_at_ms` may be long past when an entry made offline arrives.
 */
export function listPumpingChanges(
  database: Database,
  household_id: string,
  since: number,
): PumpingChanges {
  const rows = database.all(
    `SELECT * FROM pumpings WHERE household_id = ? AND change_number > ?
     ORDER BY change_number LIMIT ?`,
    ...[household_id, since, CHANGES_PER_REPLY + 1],
  );
  const sent_rows = rows.slice(0, CHANGES_PER_REPLY);
  const last_row = sent_rows.at(-1);
  return {
    pumpings: sent_rows.map(pumpingFromRow),
    next_since: last_row ? changeNumberSchema.parse(last_row).change_number : since,
    has_more: rows.length > sent_rows.length,
  };
}
