import assert from 'node:assert/strict';
import { test } from 'node:test';

import { migrate, MIGRATIONS } from '../migrations.ts';
import type { Database } from '../ports/index.ts';
import { openSqliteDatabase } from '../ports/sqlite-database.ts';

const MIGRATIONS_BEFORE_SCHEDULES = 6;

const ROWS_BEFORE_SCHEDULES = `
  INSERT INTO households VALUES ('h', 'us', 1), ('other', 'metric', 1);
  INSERT INTO caregivers VALUES ('c', 'h', 'ada@example.com', 'hash', 1, 1);
  INSERT INTO babies (household_id, id, updated_at_ms, change_number, name, created_at_ms)
    VALUES ('h', 'b', 1, 1, 'Test Baby', 1), ('other', 'b', 1, 1, 'Another Baby', 1);
  INSERT INTO babies (household_id, id, updated_at_ms, change_number, is_deleted)
    VALUES ('h', 'deleted', 1, 2, 1);
  INSERT INTO feedings (household_id, id, baby_id, updated_at_ms, change_number, caregiver_id,
      occurred_at_ms, utc_offset_mins, method, contents, volume_ml, is_from_freezer)
    VALUES ('h', 'e', 'b', 1, 1, 'c', 1, 0, 'bottle', 'formula', 90, 0);`;

function databaseBeforeSchedules() {
  const database = openSqliteDatabase(':memory:');
  migrate(database, MIGRATIONS.slice(0, MIGRATIONS_BEFORE_SCHEDULES));
  database.exec(ROWS_BEFORE_SCHEDULES);
  return database;
}

const migrateToSchedules = (database: Database) =>
  migrate(database, MIGRATIONS.slice(0, MIGRATIONS_BEFORE_SCHEDULES + 1));

const addSchedule = (database: Database, household_id: string, baby_id: string, is_paused = 0) =>
  database.run(
    "INSERT INTO feeding_schedules VALUES (?, ?, 100, 4, 'monday', NULL, ?, 1, 0, 1)",
    ...[household_id, baby_id, is_paused],
  );

test('every other table keeps its rows and its rules, and no baby gets a schedule', () => {
  const database = databaseBeforeSchedules();
  const everyOtherRow = () =>
    database
      .all("SELECT type, name, sql FROM sqlite_schema WHERE type IN ('table', 'index')")
      .filter(({ name }) => !String(name).includes('feeding_schedules'))
      .map(({ type, name, sql }) => ({
        ...{ name, sql },
        rows: type === 'table' && database.all(`SELECT * FROM ${String(name)}`),
      }));
  const before = everyOtherRow();

  migrateToSchedules(database);

  assert.deepEqual(everyOtherRow(), before);
  assert.deepEqual(database.all('SELECT * FROM feeding_schedules'), []);
});

test('a baby has one schedule, is of the same household, and takes it along when it goes', () => {
  const database = databaseBeforeSchedules();
  migrateToSchedules(database);
  addSchedule(database, 'h', 'b');
  addSchedule(database, 'other', 'b');

  assert.throws(() => addSchedule(database, 'h', 'b'), /UNIQUE/);
  assert.throws(() => addSchedule(database, 'h', 'nobody'), /FOREIGN KEY/);
  assert.throws(() => addSchedule(database, 'h', 'deleted', 2), /CHECK/);

  database.run("DELETE FROM caregivers WHERE id = 'c'");
  assert.equal(database.all('SELECT * FROM feeding_schedules').length, 2);
  database.run("DELETE FROM babies WHERE household_id = 'h'");
  const left = database.all('SELECT * FROM feeding_schedules');
  assert.deepEqual(
    left.map(({ household_id }) => household_id),
    ['other'],
  );
  database.run('DELETE FROM households');
  assert.deepEqual(database.all('SELECT * FROM feeding_schedules'), []);
});
