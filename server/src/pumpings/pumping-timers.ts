import {
  LONGEST_DURATION_SECS,
  pumpingTimerSchema,
  type PumpingOrMarker,
  type PumpingTimer,
  type PumpingTimerWrite,
} from '@didsheeat/shared';

import type { SignedInCaregiver } from '../auth/index.ts';
import type { Database } from '../ports/index.ts';
import { ReplyError } from '../reply-error.ts';
import { findPumping, savePumping } from './pumpings.ts';

function findPumpingTimer(
  database: Database,
  household_id: string,
  id: string,
): PumpingTimer | undefined {
  const row = database.get(
    'SELECT * FROM pumping_timers WHERE household_id = ? AND id = ?',
    ...[household_id, id],
  );
  return row && pumpingTimerSchema.parse(row);
}

/** The timers running in the household, the first started first. */
export function listPumpingTimers(database: Database, household_id: string): PumpingTimer[] {
  return database
    .all(
      'SELECT * FROM pumping_timers WHERE household_id = ? ORDER BY started_at_ms, id',
      household_id,
    )
    .map((row) => pumpingTimerSchema.parse(row));
}

/** Starts a timer, or changes a running one unless a change as new is there. */
export function savePumpingTimer(
  database: Database,
  household_id: string,
  id: string,
  { started_at_ms, utc_offset_mins, updated_at_ms }: PumpingTimerWrite,
): PumpingTimer | undefined {
  return database.transaction(() => {
    // A start can arrive after another caregiver's stop.
    if (findPumping(database, household_id, id)) {
      throw new ReplyError(409, 'This timer has already been stopped.');
    }
    database.run(
      `INSERT INTO pumping_timers
         (household_id, id, started_at_ms, utc_offset_mins, updated_at_ms)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (household_id, id) DO UPDATE SET
         started_at_ms = excluded.started_at_ms,
         utc_offset_mins = excluded.utc_offset_mins,
         updated_at_ms = excluded.updated_at_ms
       WHERE excluded.updated_at_ms > pumping_timers.updated_at_ms`,
      ...[household_id, id, started_at_ms, utc_offset_mins, updated_at_ms],
    );
    return findPumpingTimer(database, household_id, id);
  });
}

/**
 * Replaces a running timer with the pumping it timed, logged by the caregiver who stopped it. The
 * pumping takes the timer's id, so stopping again finds it, and an edit adds its volumes.
 */
export function stopPumpingTimer(
  database: Database,
  caregiver: SignedInCaregiver,
  { id, stopped_at_ms }: { id: string; stopped_at_ms: number },
): PumpingOrMarker | undefined {
  const { household_id } = caregiver;
  return database.transaction(() => {
    const timer = findPumpingTimer(database, household_id, id);
    if (!timer) return findPumping(database, household_id, id);

    const { started_at_ms, utc_offset_mins } = timer;
    // The device that stops it may have a clock behind the one that started it.
    const duration_secs = Math.max(0, Math.round((stopped_at_ms - started_at_ms) / 1000));
    if (duration_secs > LONGEST_DURATION_SECS) {
      throw new ReplyError(400, 'A pumping lasts at most 24 hours. Choose an earlier end.');
    }
    const pumping = savePumping(database, caregiver, id, {
      occurred_at_ms: started_at_ms,
      utc_offset_mins,
      note: null,
      updated_at_ms: stopped_at_ms,
      left_volume_ml: null,
      right_volume_ml: null,
      frozen_volume_ml: null,
      duration_secs,
    });
    database.run('DELETE FROM pumping_timers WHERE household_id = ? AND id = ?', household_id, id);
    return pumping;
  });
}
