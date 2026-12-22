import { babySchema, type Baby, type BabyWrite } from '@didsheeat/shared';

import type { Database } from '../ports/index.ts';
import { ReplyError } from '../reply-error.ts';

const BABY_COLUMNS = 'id, name, date_of_birth, updated_at_ms';

/** The household's babies, the first added first. */
export function listBabies(database: Database, household_id: string): Baby[] {
  return database
    .all(
      `SELECT ${BABY_COLUMNS} FROM babies WHERE household_id = ? ORDER BY created_at_ms, id`,
      household_id,
    )
    .map((row) => babySchema.parse(row));
}

/** Creates or replaces a baby, unless a change as new is there, and returns the one now kept. */
export function saveBaby(
  database: Database,
  household_id: string,
  { id, baby, now_ms }: { id: string; baby: BabyWrite; now_ms: number },
): Baby {
  return database.transaction(() => {
    database.run(
      `INSERT INTO babies (household_id, id, name, date_of_birth, created_at_ms, updated_at_ms)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (household_id, id) DO UPDATE SET
         name = excluded.name,
         date_of_birth = excluded.date_of_birth,
         updated_at_ms = excluded.updated_at_ms
       WHERE excluded.updated_at_ms > babies.updated_at_ms`,
      ...[household_id, id, baby.name, baby.date_of_birth, now_ms, baby.updated_at_ms],
    );
    const row = database.get(
      `SELECT ${BABY_COLUMNS} FROM babies WHERE household_id = ? AND id = ?`,
      ...[household_id, id],
    );
    return babySchema.parse(row);
  });
}

/** Answers 404 for a baby the household does not have. */
export function checkBabyIsInHousehold(
  database: Database,
  household_id: string,
  baby_id: string,
): void {
  const baby = database.get(
    'SELECT id FROM babies WHERE household_id = ? AND id = ?',
    ...[household_id, baby_id],
  );
  if (!baby) throw new ReplyError(404, 'That baby is not in your household.');
}
