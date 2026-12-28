import {
  feedingScheduleSchema,
  type FeedingSchedule,
  type FeedingScheduleWrite,
} from '@didsheeat/shared';

import { checkBabyIsInHousehold } from '../babies/index.ts';
import type { Database, Row } from '../ports/index.ts';

function scheduleFromRow(row: Row): FeedingSchedule {
  return feedingScheduleSchema.parse({
    ...row,
    step_weekdays: String(row.step_weekdays).split(','),
    is_paused: row.is_paused === 1,
  });
}

/** The household's feeding schedules, in the order their babies were added. */
export function listFeedingSchedules(database: Database, household_id: string): FeedingSchedule[] {
  return database
    .all(
      `SELECT feeding_schedules.* FROM feeding_schedules
       JOIN babies ON babies.household_id = feeding_schedules.household_id
         AND babies.id = feeding_schedules.baby_id
       WHERE feeding_schedules.household_id = ?
       ORDER BY babies.created_at_ms, babies.id`,
      household_id,
    )
    .map(scheduleFromRow);
}

/** Creates or replaces a baby's schedule unless a change as new is there, and returns what is kept. */
export function saveFeedingSchedule(
  database: Database,
  household_id: string,
  baby_id: string,
  schedule: FeedingScheduleWrite,
): FeedingSchedule | undefined {
  return database.transaction(() => {
    checkBabyIsInHousehold(database, household_id, baby_id);
    const { volume_ml, step_volume_ml, maximum_volume_ml } = schedule;
    const { set_at_ms, utc_offset_mins, updated_at_ms } = schedule;
    database.run(
      `INSERT INTO feeding_schedules
         (household_id, baby_id, volume_ml, step_volume_ml, step_weekdays, maximum_volume_ml,
          is_paused, feedings_per_day, set_at_ms, utc_offset_mins, updated_at_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (household_id, baby_id) DO UPDATE SET
         volume_ml = excluded.volume_ml,
         step_volume_ml = excluded.step_volume_ml,
         step_weekdays = excluded.step_weekdays,
         maximum_volume_ml = excluded.maximum_volume_ml,
         is_paused = excluded.is_paused,
         feedings_per_day = excluded.feedings_per_day,
         set_at_ms = excluded.set_at_ms,
         utc_offset_mins = excluded.utc_offset_mins,
         updated_at_ms = excluded.updated_at_ms
       WHERE excluded.updated_at_ms > feeding_schedules.updated_at_ms`,
      ...[household_id, baby_id, volume_ml, step_volume_ml, schedule.step_weekdays.join(',')],
      ...[maximum_volume_ml, schedule.is_paused ? 1 : 0, schedule.feedings_per_day],
      ...[set_at_ms, utc_offset_mins, updated_at_ms],
    );
    const row = database.get(
      'SELECT * FROM feeding_schedules WHERE household_id = ? AND baby_id = ?',
      ...[household_id, baby_id],
    );
    return row && scheduleFromRow(row);
  });
}

/**
 * Removes a baby's schedule. It leaves no marker: the baby's own marker keeps a late change out. Call
 * it inside the transaction that deletes the baby.
 */
export function deleteFeedingScheduleOfBaby(
  database: Database,
  household_id: string,
  baby_id: string,
): void {
  database.run(
    'DELETE FROM feeding_schedules WHERE household_id = ? AND baby_id = ?',
    ...[household_id, baby_id],
  );
}
