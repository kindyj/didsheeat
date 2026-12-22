import assert from 'node:assert/strict';
import { test } from 'node:test';

import { migrate } from './migrations.ts';
import { openSqliteDatabase } from './ports/sqlite-database.ts';
import { tablesNotDeletedWithHousehold } from './testing/schema-walk.ts';

function migratedDatabase() {
  const database = openSqliteDatabase(':memory:');
  migrate(database);
  return database;
}

test('migrating twice changes nothing and keeps the rows', () => {
  const database = migratedDatabase();
  database.run("INSERT INTO households (id, display_units, created_at_ms) VALUES ('h', 'us', 1)");
  migrate(database);
  assert.equal(database.all('SELECT id FROM households').length, 1);
});

test('every table holding household data is deleted with its household', () => {
  assert.deepEqual(tablesNotDeletedWithHousehold(migratedDatabase()), []);
});

const BAD_TABLES = {
  'has no reference': 'household_id TEXT NOT NULL',
  'does not cascade': 'household_id TEXT NOT NULL REFERENCES households (id)',
  'may have no household': 'household_id TEXT REFERENCES households (id) ON DELETE CASCADE',
  'blocks the deletion of a caregiver': `
    household_id TEXT NOT NULL REFERENCES households (id) ON DELETE CASCADE,
    caregiver_id TEXT REFERENCES caregivers (id)`,
};

for (const [reason, columns] of Object.entries(BAD_TABLES)) {
  test(`the schema walk reports a table that ${reason}`, () => {
    const database = migratedDatabase();
    database.exec(`CREATE TABLE bad (${columns}) STRICT`);
    assert.deepEqual(tablesNotDeletedWithHousehold(database), ['bad']);
  });
}

test('the schema walk accepts a table that reaches the household through another', () => {
  const database = migratedDatabase();
  database.exec(`
    CREATE TABLE cots (
      id TEXT PRIMARY KEY,
      household_id TEXT NOT NULL REFERENCES households (id) ON DELETE CASCADE,
      caregiver_id TEXT REFERENCES caregivers (id) ON DELETE SET NULL
    ) STRICT;
    CREATE TABLE blankets (cot_id TEXT NOT NULL REFERENCES cots (id) ON DELETE CASCADE) STRICT;`);
  assert.deepEqual(tablesNotDeletedWithHousehold(database), []);
});
