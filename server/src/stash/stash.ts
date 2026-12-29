import { STASH_USE_DAYS, stashSchema, type Stash } from '@didsheeat/shared';

import type { Database } from '../ports/index.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The household's frozen milk: what its pumpings put in the freezer less what its bottles took out.
 * All of a fortified bottle's `volume_ml` is breast milk, because formula is not counted as volume.
 */
export function readStash(database: Database, household_id: string, now_ms: number): Stash {
  const since_ms = now_ms - STASH_USE_DAYS * DAY_MS;
  const row = database.get(
    `SELECT
       (SELECT COALESCE(SUM(frozen_volume_ml), 0) FROM pumpings
        WHERE household_id = ? AND is_deleted = 0) - COALESCE(SUM(volume_ml), 0) AS volume_ml,
       COALESCE(SUM(volume_ml) FILTER (WHERE occurred_at_ms > ? AND occurred_at_ms <= ?), 0)
         AS used_volume_ml,
       COALESCE(MIN(occurred_at_ms) <= ?, 0) AS has_enough_history
     FROM feedings
     WHERE household_id = ? AND is_deleted = 0 AND is_from_freezer = 1`,
    ...[household_id, since_ms, now_ms, since_ms, household_id],
  );
  return stashSchema.parse({ ...row, has_enough_history: row?.has_enough_history === 1 });
}
