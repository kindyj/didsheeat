import type { BabyOrMarker } from '@didsheeat/shared';

import type { SignedInCaregiver } from '../auth/index.ts';
import { deleteDiapersOfBaby } from '../diapers/index.ts';
import {
  deleteBreastTimersOfBaby,
  deleteFeedingScheduleOfBaby,
  deleteFeedingsOfBaby,
} from '../feedings/index.ts';
import { requireOwner } from '../households/index.ts';
import type { Database } from '../ports/index.ts';
import { deleteWeighInsOfBaby } from '../weigh-ins/index.ts';
import { findBaby, NEXT_CHANGE_NUMBER } from './babies.ts';

/**
 * Erases a baby and every entry recorded for it, leaves their markers and removes its running
 * timers and its feeding schedule, unless the baby was changed since. Returns what is now kept. Only
 * the owner may. A new kind of entry about a baby is erased here too.
 */
export function deleteBaby(
  database: Database,
  owner: SignedInCaregiver,
  { id, updated_at_ms }: { id: string; updated_at_ms: number },
): BabyOrMarker | undefined {
  const { household_id } = owner;
  return database.transaction(() => {
    requireOwner(database, owner, 'Only the owner of the household can delete a baby.');
    const { changed_rows } = database.run(
      `UPDATE babies SET
         is_deleted = 1,
         updated_at_ms = ?,
         change_number = ${NEXT_CHANGE_NUMBER},
         name = NULL,
         date_of_birth = NULL,
         due_date = NULL,
         sex = NULL,
         created_at_ms = NULL
       WHERE household_id = ? AND id = ? AND is_deleted = 0 AND updated_at_ms <= ?`,
      ...[updated_at_ms, household_id, household_id, id, updated_at_ms],
    );
    if (changed_rows > 0) {
      const deletion = { baby_id: id, updated_at_ms };
      deleteFeedingsOfBaby(database, household_id, deletion);
      deleteDiapersOfBaby(database, household_id, deletion);
      deleteWeighInsOfBaby(database, household_id, deletion);
      deleteFeedingScheduleOfBaby(database, household_id, id);
      deleteBreastTimersOfBaby(database, household_id, id);
    }
    return findBaby(database, household_id, id);
  });
}
