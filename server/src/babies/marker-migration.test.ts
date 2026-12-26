import assert from 'node:assert/strict';
import { test } from 'node:test';

import { migrate, MIGRATIONS } from '../migrations.ts';
import type { Database } from '../ports/index.ts';
import { openSqliteDatabase } from '../ports/sqlite-database.ts';

const MIGRATIONS_BEFORE_MARKERS = 5;

/** Two households, one with babies added in neither the order of their rows nor of their ids. */
const ROWS_BEFORE_MARKERS = `
  INSERT INTO households VALUES ('twins', 'us', 1), ('one', 'metric', 1);
  INSERT INTO caregivers VALUES
    ('a', 'twins', 'ada@example.com', 'hash-a', 1, 1), ('b', 'one', 'bob@example.com', 'hash-b', 1, 1);
  INSERT INTO babies VALUES
    ('twins', 'x', 'Third Baby', NULL, 30, 31),
    ('twins', 'y', 'First Baby', '2026-01-31', 10, 40),
    ('twins', 'z', 'Second Baby', NULL, 20, 21),
    ('one', 'x', 'Only Baby', '2026-02-01', 50, 51);
  INSERT INTO breast_timers VALUES ('twins', 'e', 'x', 'left', 0, 1, 0, 1);
  INSERT INTO pumping_timers VALUES ('twins', 'e', 1, 0, 1);
  INSERT INTO feedings (household_id, id, baby_id, updated_at_ms, change_number, caregiver_id,
      occurred_at_ms, utc_offset_mins, method, side, duration_secs)
    VALUES ('twins', 'e', 'x', 1, 7, 'a', 1, 0, 'breast', 'left', 60);
  INSERT INTO feedings (household_id, id, baby_id, updated_at_ms, change_number, is_deleted)
    VALUES ('twins', 'deleted', 'y', 1, 8, 1);
  INSERT INTO diapers (household_id, id, baby_id, updated_at_ms, change_number, caregiver_id,
      occurred_at_ms, utc_offset_mins, is_wet, is_dirty)
    VALUES ('one', 'e', 'x', 1, 3, 'b', 1, 0, 1, 0);
  INSERT INTO pumpings (household_id, id, updated_at_ms, change_number, caregiver_id,
      occurred_at_ms, utc_offset_mins, duration_secs)
    VALUES ('one', 'e', 1, 1, 'b', 1, 0, 60);
  INSERT INTO weigh_ins (household_id, id, baby_id, updated_at_ms, change_number, caregiver_id,
      occurred_at_ms, utc_offset_mins, weight_grams)
    VALUES ('twins', 'e', 'z', 1, 1, 'a', 1, 0, 4200);`;

function databaseBeforeMarkers() {
  const database = openSqliteDatabase(':memory:');
  migrate(database, MIGRATIONS.slice(0, MIGRATIONS_BEFORE_MARKERS));
  database.exec(ROWS_BEFORE_MARKERS);
  return database;
}

const migrateToMarkers = (database: Database) =>
  migrate(database, MIGRATIONS.slice(0, MIGRATIONS_BEFORE_MARKERS + 1));

const BABIES_AS_BEFORE = `
  SELECT household_id, id, name, date_of_birth, created_at_ms, updated_at_ms FROM babies
  ORDER BY household_id, id`;

test('every baby keeps what was recorded of it, and none is deleted', () => {
  const database = databaseBeforeMarkers();
  const before = database.all(BABIES_AS_BEFORE);
  assert.equal(before.length, 4);

  migrateToMarkers(database);

  assert.deepEqual(database.all(BABIES_AS_BEFORE), before);
  assert.deepEqual(database.all('SELECT id FROM babies WHERE is_deleted <> 0'), []);
});

test('the babies of each household are numbered in the order they were added', () => {
  const database = databaseBeforeMarkers();
  migrateToMarkers(database);
  const numbered = database
    .all('SELECT name, change_number FROM babies ORDER BY household_id, change_number')
    .map(({ name, change_number }) => [name, change_number]);
  assert.deepEqual(numbered, [
    ['Only Baby', 1],
    ['First Baby', 1],
    ['Second Baby', 2],
    ['Third Baby', 3],
  ]);
});

test('every other table keeps its rows and its rules', () => {
  const database = databaseBeforeMarkers();
  const everyOtherTable = () =>
    database
      .all("SELECT name, sql FROM sqlite_schema WHERE type = 'table' ORDER BY name")
      .filter(({ name }) => name !== 'babies')
      .map(({ name, sql }) => ({ name, sql, rows: database.all(`SELECT * FROM ${String(name)}`) }));
  const before = everyOtherTable();

  migrateToMarkers(database);

  assert.deepEqual(everyOtherTable(), before);
});

test('entries still refer to a baby of their household, and go with the household', () => {
  const database = databaseBeforeMarkers();
  migrateToMarkers(database);

  const moveToNobody = () => database.run("UPDATE feedings SET baby_id = 'nobody'");
  assert.throws(moveToNobody, /FOREIGN KEY/);
  database.run("DELETE FROM households WHERE id = 'twins'");

  const left = database.all('SELECT name FROM babies').map(({ name }) => name);
  assert.deepEqual(left, ['Only Baby']);
  for (const table of ['feedings', 'weigh_ins', 'breast_timers']) {
    assert.deepEqual(database.all(`SELECT * FROM ${table}`), [], table);
  }
});

test('a database with no babies is migrated without an error', () => {
  const database = openSqliteDatabase(':memory:');
  migrate(database);
  assert.deepEqual(database.all('SELECT * FROM babies'), []);
});
