import type { Database } from '../ports/index.ts';

export interface BabyDeletion {
  baby_id: string;
  updated_at_ms: number;
}

interface EntryTable {
  table: 'feedings' | 'diapers' | 'weigh_ins';
  /** What deleting an entry sets: `is_deleted`, and null in every column with contents. */
  erasure: string;
}

/**
 * Leaves a marker in place of each entry of one kind about a baby, whenever it was last changed. Each
 * gets a change number of its own above the household's highest, in the order they had, so that
 * devices catch up on them. Call it inside the transaction that deletes the baby.
 */
export function eraseEntriesOfBaby(
  database: Database,
  household_id: string,
  { table, erasure, baby_id, updated_at_ms }: EntryTable & BabyDeletion,
): void {
  database.run(
    `UPDATE ${table} SET
       ${erasure},
       updated_at_ms = MAX(updated_at_ms, ?),
       change_number = renumbered.new_change_number
     FROM (
       SELECT id AS erased_id,
         (SELECT MAX(change_number) FROM ${table} WHERE household_id = ?)
           + ROW_NUMBER() OVER (ORDER BY change_number) AS new_change_number
       FROM ${table} WHERE household_id = ? AND baby_id = ? AND is_deleted = 0
     ) AS renumbered
     WHERE household_id = ? AND id = renumbered.erased_id`,
    ...[updated_at_ms, household_id, household_id, baby_id, household_id],
  );
}
