import {
  breastTimerSchema,
  LONGEST_DURATION_SECS,
  type BreastTimer,
  type BreastTimerWrite,
  type FeedingOrMarker,
} from '@didsheeat/shared';

import type { SignedInCaregiver } from '../auth/index.ts';
import { checkBabyIsInHousehold } from '../babies/index.ts';
import type { Database, Row } from '../ports/index.ts';
import { ReplyError } from '../reply-error.ts';
import { findFeeding, saveFeeding } from './feedings.ts';

function timerFromRow(row: Row): BreastTimer {
  return breastTimerSchema.parse({ ...row, has_switched_side: row.has_switched_side === 1 });
}

function findBreastTimer(
  database: Database,
  household_id: string,
  id: string,
): BreastTimer | undefined {
  const row = database.get(
    'SELECT * FROM breast_timers WHERE household_id = ? AND id = ?',
    ...[household_id, id],
  );
  return row && timerFromRow(row);
}

/** The timers running in the household, the first started first. */
export function listBreastTimers(database: Database, household_id: string): BreastTimer[] {
  return database
    .all(
      'SELECT * FROM breast_timers WHERE household_id = ? ORDER BY started_at_ms, id',
      household_id,
    )
    .map(timerFromRow);
}

/** Starts a timer, or changes a running one unless a change as new is there. */
export function saveBreastTimer(
  database: Database,
  household_id: string,
  id: string,
  timer: BreastTimerWrite,
): BreastTimer | undefined {
  const { baby_id, side, started_at_ms, utc_offset_mins, updated_at_ms } = timer;
  return database.transaction(() => {
    checkBabyIsInHousehold(database, household_id, baby_id);
    // A start or a switch can arrive after another caregiver's stop.
    if (findFeeding(database, household_id, id)) {
      throw new ReplyError(409, 'This timer has already been stopped.');
    }
    database.run(
      `INSERT INTO breast_timers
         (household_id, id, baby_id, side, has_switched_side, started_at_ms, utc_offset_mins,
          updated_at_ms)
       VALUES (?, ?, ?, ?, 0, ?, ?, ?)
       ON CONFLICT (household_id, id) DO UPDATE SET
         baby_id = excluded.baby_id,
         has_switched_side = has_switched_side OR side <> excluded.side,
         side = excluded.side,
         started_at_ms = excluded.started_at_ms,
         utc_offset_mins = excluded.utc_offset_mins,
         updated_at_ms = excluded.updated_at_ms
       WHERE excluded.updated_at_ms > breast_timers.updated_at_ms`,
      ...[household_id, id, baby_id, side, started_at_ms, utc_offset_mins, updated_at_ms],
    );
    return findBreastTimer(database, household_id, id);
  });
}

/** Stops a baby's timers without a feeding. Call it inside the transaction that deletes the baby. */
export function deleteBreastTimersOfBaby(
  database: Database,
  household_id: string,
  baby_id: string,
): void {
  database.run(
    'DELETE FROM breast_timers WHERE household_id = ? AND baby_id = ?',
    ...[household_id, baby_id],
  );
}

/**
 * Replaces a running timer with the feeding it timed, logged by the caregiver who stopped it. The
 * feeding takes the timer's id, so stopping again finds it.
 */
export function stopBreastTimer(
  database: Database,
  caregiver: SignedInCaregiver,
  { id, stopped_at_ms }: { id: string; stopped_at_ms: number },
): FeedingOrMarker | undefined {
  const { household_id } = caregiver;
  return database.transaction(() => {
    const timer = findBreastTimer(database, household_id, id);
    if (!timer) return findFeeding(database, household_id, id);

    const { baby_id, side, has_switched_side, started_at_ms, utc_offset_mins } = timer;
    // The device that stops it may have a clock behind the one that started it.
    const duration_secs = Math.max(0, Math.round((stopped_at_ms - started_at_ms) / 1000));
    if (duration_secs > LONGEST_DURATION_SECS) {
      throw new ReplyError(400, 'A feeding lasts at most 24 hours. Choose an earlier end.');
    }
    const feeding = saveFeeding(database, caregiver, id, {
      baby_id,
      occurred_at_ms: started_at_ms,
      utc_offset_mins,
      note: null,
      updated_at_ms: stopped_at_ms,
      method: 'breast',
      side: has_switched_side ? 'both' : side,
      duration_secs,
    });
    database.run('DELETE FROM breast_timers WHERE household_id = ? AND id = ?', household_id, id);
    return feeding;
  });
}
