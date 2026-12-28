import assert from 'node:assert/strict';
import { test } from 'node:test';

import { migrate, MIGRATIONS } from '../migrations.ts';
import type { Database } from '../ports/index.ts';
import { openSqliteDatabase } from '../ports/sqlite-database.ts';

const MIGRATIONS_BEFORE_CLOTHED = 8;

const ROWS_BEFORE_CLOTHED = `
  INSERT INTO households VALUES ('h', 'us', 1);
  INSERT INTO babies (household_id, id, updated_at_ms, change_number, name, created_at_ms)
    VALUES ('h', 'b', 1, 1, 'Test Baby', 1);
  INSERT INTO weigh_ins (household_id, id, baby_id, updated_at_ms, change_number, occurred_at_ms,
      utc_offset_mins, note, weight_grams)
    VALUES ('h', 'e', 'b', 1, 1, 1, -300, 'a note', 4200);
  INSERT INTO weigh_ins (household_id, id, baby_id, updated_at_ms, change_number, is_deleted)
    VALUES ('h', 'deleted', 'b', 1, 2, 1);`;

const everyWeighIn = (database: Database) =>
  database.all('SELECT * FROM weigh_ins ORDER BY change_number').map((row) => ({ ...row }));

function databaseBeforeClothed() {
  const database = openSqliteDatabase(':memory:');
  migrate(database, MIGRATIONS.slice(0, MIGRATIONS_BEFORE_CLOTHED));
  database.exec(ROWS_BEFORE_CLOTHED);
  return database;
}

const migrateToClothed = (database: Database) =>
  migrate(database, MIGRATIONS.slice(0, MIGRATIONS_BEFORE_CLOTHED + 1));

test('a weigh-in or marker saved before keeps every part, and says neither', () => {
  const database = databaseBeforeClothed();
  const before = everyWeighIn(database);
  migrateToClothed(database);
  assert.equal(before.length, 2);
  assert.deepEqual(
    everyWeighIn(database),
    before.map((row) => ({ ...row, is_clothed: null })),
  );
});

test('a weigh-in is clothed, unclothed or neither, and a marker is neither', () => {
  const database = databaseBeforeClothed();
  migrateToClothed(database);
  const setClothed = (id: string, is_clothed: number | null) => () =>
    database.run('UPDATE weigh_ins SET is_clothed = ? WHERE id = ?', is_clothed, id);
  for (const is_clothed of [0, 1, null]) assert.doesNotThrow(setClothed('e', is_clothed));
  assert.throws(setClothed('e', 2), /CHECK/);
  for (const is_clothed of [0, 1]) assert.throws(setClothed('deleted', is_clothed), /CHECK/);
});
