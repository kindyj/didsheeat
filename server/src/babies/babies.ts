import {
  babyOrMarkerSchema,
  babySchema,
  type Baby,
  type BabyChanges,
  type BabyOrMarker,
  type BabyWrite,
} from '@didsheeat/shared';
import { z } from 'zod';

import type { Database, Row } from '../ports/index.ts';
import { ReplyError } from '../reply-error.ts';

const CHANGES_PER_REPLY = 500;

/** One more than the household's last change to a baby. It takes the household's id. */
export const NEXT_CHANGE_NUMBER =
  '(SELECT COALESCE(MAX(change_number), 0) + 1 FROM babies WHERE household_id = ?)';

/** SQLite has no booleans. The schema of a marker drops the empty columns. */
function babyFromRow(row: Row): BabyOrMarker {
  return babyOrMarkerSchema.parse({ ...row, is_deleted: row.is_deleted === 1 });
}

/** The household's babies, the first added first. */
export function listBabies(database: Database, household_id: string): Baby[] {
  return database
    .all(
      'SELECT * FROM babies WHERE household_id = ? AND is_deleted = 0 ORDER BY created_at_ms, id',
      household_id,
    )
    .map((row) => babySchema.parse(babyFromRow(row)));
}

/** The baby, or the marker of a deleted one. */
export function findBaby(
  database: Database,
  household_id: string,
  id: string,
): BabyOrMarker | undefined {
  const row = database.get(
    'SELECT * FROM babies WHERE household_id = ? AND id = ?',
    ...[household_id, id],
  );
  return row && babyFromRow(row);
}

/**
 * Creates or replaces a baby, unless it was deleted or a change as new is there, and returns what is
 * now kept.
 */
export function saveBaby(
  database: Database,
  household_id: string,
  { id, baby, now_ms }: { id: string; baby: BabyWrite; now_ms: number },
): BabyOrMarker | undefined {
  return database.transaction(() => {
    database.run(
      `INSERT INTO babies
         (household_id, id, name, date_of_birth, due_date, sex, created_at_ms, updated_at_ms,
          change_number)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ${NEXT_CHANGE_NUMBER})
       ON CONFLICT (household_id, id) DO UPDATE SET
         name = excluded.name,
         date_of_birth = excluded.date_of_birth,
         due_date = excluded.due_date,
         sex = excluded.sex,
         updated_at_ms = excluded.updated_at_ms,
         change_number = excluded.change_number
       WHERE babies.is_deleted = 0 AND excluded.updated_at_ms > babies.updated_at_ms`,
      ...[household_id, id, baby.name, baby.date_of_birth, baby.due_date, baby.sex, now_ms],
      baby.updated_at_ms,
      household_id,
    );
    return findBaby(database, household_id, id);
  });
}

const changeNumberSchema = z.object({ change_number: z.int() });

/** The household's babies and markers changed after the change numbered `since`, in that order. */
export function listBabyChanges(
  database: Database,
  household_id: string,
  since: number,
): BabyChanges {
  const rows = database.all(
    `SELECT * FROM babies WHERE household_id = ? AND change_number > ?
     ORDER BY change_number LIMIT ?`,
    ...[household_id, since, CHANGES_PER_REPLY + 1],
  );
  const sent_rows = rows.slice(0, CHANGES_PER_REPLY);
  const last_row = sent_rows.at(-1);
  return {
    babies: sent_rows.map(babyFromRow),
    next_since: last_row ? changeNumberSchema.parse(last_row).change_number : since,
    has_more: rows.length > sent_rows.length,
  };
}

/** Answers 404 for a baby the household does not have, or has deleted. */
export function checkBabyIsInHousehold(
  database: Database,
  household_id: string,
  baby_id: string,
): void {
  const baby = database.get(
    'SELECT id FROM babies WHERE household_id = ? AND id = ? AND is_deleted = 0',
    ...[household_id, baby_id],
  );
  if (!baby) throw new ReplyError(404, 'That baby is not in your household.');
}
