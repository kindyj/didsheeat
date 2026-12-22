import {
  feedingOrMarkerSchema,
  feedingSchema,
  type Feeding,
  type FeedingChanges,
  type FeedingOrMarker,
  type FeedingWrite,
} from '@didsheeat/shared';
import { z } from 'zod';

import type { SignedInCaregiver } from '../auth/index.ts';
import { checkBabyIsInHousehold } from '../babies/index.ts';
import type { Database, Row } from '../ports/index.ts';

export const CHANGES_PER_REPLY = 500;

/** One more than the household's last change. It takes the household's id. */
const NEXT_CHANGE_NUMBER =
  '(SELECT COALESCE(MAX(change_number), 0) + 1 FROM feedings WHERE household_id = ?)';

/** SQLite has no booleans. The schema drops the columns that the kind of feeding does not have. */
function feedingFromRow(row: Row): FeedingOrMarker {
  return feedingOrMarkerSchema.parse({
    ...row,
    is_deleted: row.is_deleted === 1,
    is_from_freezer: row.is_from_freezer === 1,
  });
}

/** The feeding, or the marker of a deleted one. */
export function findFeeding(
  database: Database,
  household_id: string,
  id: string,
): FeedingOrMarker | undefined {
  const row = database.get(
    'SELECT * FROM feedings WHERE household_id = ? AND id = ?',
    ...[household_id, id],
  );
  return row && feedingFromRow(row);
}

/**
 * Creates or replaces a feeding, unless it was deleted or a change as new is there, and returns what
 * is now kept. An edit does not change who logged it. Call it inside a transaction.
 */
export function saveFeeding(
  database: Database,
  { id: caregiver_id, household_id }: SignedInCaregiver,
  id: string,
  feeding: FeedingWrite,
): FeedingOrMarker | undefined {
  checkBabyIsInHousehold(database, household_id, feeding.baby_id);
  const { baby_id, occurred_at_ms, utc_offset_mins, note, updated_at_ms, method } = feeding;
  const breast = method === 'breast' ? feeding : undefined;
  const bottle = method === 'bottle' ? feeding : undefined;
  database.run(
    `INSERT INTO feedings
       (household_id, id, baby_id, updated_at_ms, caregiver_id, occurred_at_ms, utc_offset_mins,
        note, method, side, duration_secs, contents, volume_ml, is_from_freezer, change_number)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${NEXT_CHANGE_NUMBER})
     ON CONFLICT (household_id, id) DO UPDATE SET
       baby_id = excluded.baby_id,
       updated_at_ms = excluded.updated_at_ms,
       occurred_at_ms = excluded.occurred_at_ms,
       utc_offset_mins = excluded.utc_offset_mins,
       note = excluded.note,
       method = excluded.method,
       side = excluded.side,
       duration_secs = excluded.duration_secs,
       contents = excluded.contents,
       volume_ml = excluded.volume_ml,
       is_from_freezer = excluded.is_from_freezer,
       change_number = excluded.change_number
     WHERE feedings.is_deleted = 0 AND excluded.updated_at_ms > feedings.updated_at_ms`,
    ...[household_id, id, baby_id, updated_at_ms, caregiver_id, occurred_at_ms, utc_offset_mins],
    ...[note, method, breast?.side ?? null, breast?.duration_secs ?? null],
    ...[bottle?.contents ?? null, bottle?.volume_ml ?? null],
    bottle ? Number(bottle.is_from_freezer) : null,
    household_id,
  );
  return findFeeding(database, household_id, id);
}

/**
 * Erases what a feeding held and leaves a marker, unless it was edited since, and returns what is
 * now kept. A new column that holds contents is set to null here too.
 */
export function deleteFeeding(
  database: Database,
  household_id: string,
  { id, updated_at_ms }: { id: string; updated_at_ms: number },
): FeedingOrMarker | undefined {
  return database.transaction(() => {
    database.run(
      `UPDATE feedings SET
         is_deleted = 1,
         updated_at_ms = ?,
         change_number = ${NEXT_CHANGE_NUMBER},
         caregiver_id = NULL,
         occurred_at_ms = NULL,
         utc_offset_mins = NULL,
         note = NULL,
         method = NULL,
         side = NULL,
         duration_secs = NULL,
         contents = NULL,
         volume_ml = NULL,
         is_from_freezer = NULL
       WHERE household_id = ? AND id = ? AND is_deleted = 0 AND updated_at_ms <= ?`,
      ...[updated_at_ms, household_id, household_id, id, updated_at_ms],
    );
    return findFeeding(database, household_id, id);
  });
}

/** One baby's feedings from the first instant up to, not including, the second. */
export function listFeedings(
  database: Database,
  household_id: string,
  { baby_id, from_ms, until_ms }: { baby_id: string; from_ms: number; until_ms: number },
): Feeding[] {
  checkBabyIsInHousehold(database, household_id, baby_id);
  return database
    .all(
      `SELECT * FROM feedings
       WHERE household_id = ? AND baby_id = ? AND occurred_at_ms >= ? AND occurred_at_ms < ?
         AND is_deleted = 0
       ORDER BY occurred_at_ms, id`,
      ...[household_id, baby_id, from_ms, until_ms],
    )
    .map((row) => feedingSchema.parse(feedingFromRow(row)));
}

const changeNumberSchema = z.object({ change_number: z.int() });

/**
 * The household's feedings and markers changed after the change numbered `since`. The order is the
 * server's own: a device's `updated_at_ms` may be long past when an entry made offline arrives.
 */
export function listFeedingChanges(
  database: Database,
  household_id: string,
  since: number,
): FeedingChanges {
  const rows = database.all(
    `SELECT * FROM feedings WHERE household_id = ? AND change_number > ?
     ORDER BY change_number LIMIT ?`,
    ...[household_id, since, CHANGES_PER_REPLY + 1],
  );
  const sent_rows = rows.slice(0, CHANGES_PER_REPLY);
  const last_row = sent_rows.at(-1);
  return {
    feedings: sent_rows.map(feedingFromRow),
    next_since: last_row ? changeNumberSchema.parse(last_row).change_number : since,
    has_more: rows.length > sent_rows.length,
  };
}
