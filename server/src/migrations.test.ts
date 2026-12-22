import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { migrate, MIGRATIONS } from './migrations.ts';
import type { Database } from './ports/index.ts';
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

const REBUILD_HOUSEHOLDS = `
  CREATE TABLE new_households (
    id TEXT PRIMARY KEY,
    display_units TEXT NOT NULL,
    created_at_ms INTEGER NOT NULL
  ) STRICT;
  INSERT INTO new_households SELECT id, display_units, created_at_ms FROM households;
  DROP TABLE households;
  ALTER TABLE new_households RENAME TO households;`;

function databaseWithCaregiver() {
  const database = migratedDatabase();
  database.exec(`
    INSERT INTO households VALUES ('h', 'us', 1);
    INSERT INTO caregivers VALUES ('c', 'h', 'ada@example.test', 'hash', 1);`);
  return database;
}

test('a migration that rebuilds a table keeps the rows that refer to it', () => {
  const database = databaseWithCaregiver();

  migrate(database, [...MIGRATIONS, REBUILD_HOUSEHOLDS]);

  assert.equal(database.all('SELECT id FROM caregivers').length, 1);
  database.run('DELETE FROM households');
  assert.equal(database.all('SELECT id FROM caregivers').length, 0);
});

test('a migration that leaves a row referring to nothing is undone, and the rules stay on', () => {
  const database = databaseWithCaregiver();

  assert.throws(
    () => migrate(database, [...MIGRATIONS, 'DELETE FROM households']),
    /leaves rows in caregivers/,
  );

  assert.equal(database.all('SELECT id FROM households').length, 1);
  assert.equal(database.get('PRAGMA user_version')?.user_version, MIGRATIONS.length);
  assert.throws(
    () => database.run("INSERT INTO caregivers VALUES ('d', 'none', 'b@example.test', 'hash', 1)"),
    /FOREIGN KEY/,
  );
});

test('a migration another process has just made is not made again', async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'didsheeat-database-'));
  const path = join(folder, 'test.db');
  const [first, second] = [openSqliteDatabase(path), openSqliteDatabase(path)];
  t.after(async () => {
    first.close();
    second.close();
    await rm(folder, { recursive: true });
  });
  const migratedMeanwhile: Database = {
    ...second,
    transaction(work) {
      migrate(first);
      return second.transaction(work);
    },
  };

  migrate(migratedMeanwhile);

  assert.equal(second.get('PRAGMA user_version')?.user_version, MIGRATIONS.length);
});

test('every table holding household data is deleted with its household', () => {
  assert.deepEqual(tablesNotDeletedWithHousehold(migratedDatabase()), []);
});

const EVERY_ENTRYS_CONTENTS = {
  caregiver_id: "'c'",
  occurred_at_ms: '1',
  utc_offset_mins: '0',
  note: "'a note'",
};
const CONTENTS: Record<string, Record<string, string>> = {
  feedings: {
    ...EVERY_ENTRYS_CONTENTS,
    method: "'breast'",
    side: "'left'",
    duration_secs: '1',
    contents: "'formula'",
    volume_ml: '1',
    is_from_freezer: '0',
  },
  diapers: { ...EVERY_ENTRYS_CONTENTS, is_wet: '0', is_dirty: '0' },
  pumpings: {
    ...EVERY_ENTRYS_CONTENTS,
    left_volume_ml: '0',
    right_volume_ml: '0',
    frozen_volume_ml: '1',
    duration_secs: '0',
  },
  weigh_ins: { ...EVERY_ENTRYS_CONTENTS, weight_grams: '1' },
};

for (const [table, contents] of Object.entries(CONTENTS)) {
  test(`the marker of a deleted entry in ${table} may hold no contents`, () => {
    const database = databaseWithCaregiver();
    const [baby_column, baby_value] = table === 'pumpings' ? ['', ''] : ['baby_id,', "'b',"];
    database.exec(`
      INSERT INTO babies VALUES ('h', 'b', 'Test Baby', NULL, 1, 1);
      INSERT INTO ${table} (household_id, id, ${baby_column} updated_at_ms, change_number, is_deleted)
        VALUES ('h', 'e', ${baby_value} 1, 1, 1);`);
    for (const [column, value] of Object.entries(contents)) {
      const fill = () => database.run(`UPDATE ${table} SET ${column} = ${value}`);
      assert.throws(fill, /CHECK/, column);
    }
  });
}

const BAD_TABLES = {
  'has no reference': 'household_id TEXT NOT NULL',
  'does not cascade': 'household_id TEXT NOT NULL REFERENCES households (id)',
  'may have no household': 'household_id TEXT REFERENCES households (id) ON DELETE CASCADE',
  'blocks the deletion of a caregiver': `
    household_id TEXT NOT NULL REFERENCES households (id) ON DELETE CASCADE,
    caregiver_id TEXT REFERENCES caregivers (id)`,
  'needs a caregiver it would lose': `
    household_id TEXT NOT NULL REFERENCES households (id) ON DELETE CASCADE,
    caregiver_id TEXT NOT NULL REFERENCES caregivers (id) ON DELETE SET NULL`,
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
