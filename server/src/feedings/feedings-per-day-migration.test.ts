import assert from 'node:assert/strict';
import { test } from 'node:test';

import { migrate, MIGRATIONS } from '../migrations.ts';
import type { Database } from '../ports/index.ts';
import { openSqliteDatabase } from '../ports/sqlite-database.ts';

const MIGRATIONS_BEFORE_FEEDINGS_PER_DAY = 7;

const ROWS_BEFORE_FEEDINGS_PER_DAY = `
  INSERT INTO households VALUES ('h', 'us', 1);
  INSERT INTO babies (household_id, id, updated_at_ms, change_number, name, created_at_ms)
    VALUES ('h', 'b', 1, 1, 'Test Baby', 1), ('h', 'twin', 1, 2, 'Another Baby', 1);
  INSERT INTO feeding_schedules VALUES ('h', 'b', 100, 4, 'monday,thursday', 150, 0, 1, -300, 1);`;

function migratedDatabase(): Database {
  const database = openSqliteDatabase(':memory:');
  migrate(database, MIGRATIONS.slice(0, MIGRATIONS_BEFORE_FEEDINGS_PER_DAY));
  database.exec(ROWS_BEFORE_FEEDINGS_PER_DAY);
  migrate(database, MIGRATIONS.slice(0, MIGRATIONS_BEFORE_FEEDINGS_PER_DAY + 1));
  return database;
}

test('a schedule saved before keeps every part and has 8 feedings a day', () => {
  assert.deepEqual(
    migratedDatabase()
      .all('SELECT * FROM feeding_schedules')
      .map((row) => ({ ...row })),
    [
      {
        household_id: 'h',
        baby_id: 'b',
        volume_ml: 100,
        step_volume_ml: 4,
        step_weekdays: 'monday,thursday',
        maximum_volume_ml: 150,
        is_paused: 0,
        set_at_ms: 1,
        utc_offset_mins: -300,
        updated_at_ms: 1,
        feedings_per_day: 8,
      },
    ],
  );
});

test('a schedule has from 1 to 24 feedings a day', () => {
  const database = migratedDatabase();
  const setFeedings = (feedings_per_day: number | null) =>
    database.run('UPDATE feeding_schedules SET feedings_per_day = ?', feedings_per_day);
  for (const feedings_per_day of [1, 24]) assert.doesNotThrow(() => setFeedings(feedings_per_day));
  for (const feedings_per_day of [0, 25])
    assert.throws(() => setFeedings(feedings_per_day), /CHECK/);
  assert.throws(() => setFeedings(null), /NOT NULL/);
});
