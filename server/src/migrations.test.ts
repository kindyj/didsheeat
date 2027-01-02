import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';

import { migrate, MIGRATIONS } from './migrations.ts';
import type { Database } from './ports/index.ts';
import { openSqliteDatabase } from './ports/sqlite-database.ts';
import { householdsWithoutOneOwner, tablesNotDeletedWithHousehold } from './testing/schema-walk.ts';
import { newTestFolder } from './testing/test-folder.ts';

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

/**
 * The SHA-256 of each migration the live database has had, in the order it had them. A digest is only
 * ever added at the end: a database is taken past a migration by its place in the list.
 */
const PUBLISHED_DIGESTS = [
  '224bc94bd402f2a8212269ced1dd7873081ed235f4262682978fc5261aae7aeb',
  'ddb172fc9751d398310c625855aa3b0ea8158b51f25ac3574f85d3654528f4f2',
  '01a3836557ddef5c893826fd329000501e5e8fd8f03fe594a1fab25bcb552baa',
  '065966950b8368e8919c6e896f64dea892d6c6d6f96cbf27108a9e467b7015a0',
  '1045649c68ce45d3c619362c0e3d9d45ee7416cd76e340db9d58a5146be2861d',
  '45012d74168f7527e3543c76ceb7c978778d93cea242edda35550d9db9d152e9',
  '3a48277b5f24bc79a78f234cada24be1d66727d320af1b9fc074b40a693a61c6',
  'ab8d16199b6dc350e7bf1dfee2235b458855184477d892047f63c4f43556e201',
  '3981b5fe904e60befc3c78357c24933c824bf54894398b5dcafb219c6bb529de',
  '8fd8b6fa354d6e2d6e09510bf929f16ee38a3704274ef3119c00900441dd7d28',
  'fe1cd58db1d239c77f7a4e8665c91da538c6549a31b3bf0b2162f48040bbf5ff',
  '1a87b4f6af1e2ef7ee6032d8dda7f0e3565a2edfd6534ac7232401f5c33f18d3',
];

test('every published migration is in its place, with its text unchanged', () => {
  const digests = MIGRATIONS.map((sql) => createHash('sha256').update(sql).digest('hex'));

  for (const [index, published] of PUBLISHED_DIGESTS.entries()) {
    assert.equal(digests[index], published, `migration ${index + 1} is not the published one`);
  }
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
    INSERT INTO caregivers VALUES ('c', 'h', 'ada@example.test', 'hash', 1, 1);`);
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
    () =>
      database.run("INSERT INTO caregivers VALUES ('d', 'none', 'b@example.test', 'hash', 1, 1)"),
    /FOREIGN KEY/,
  );
});

test('a migration another process has just made is not made again', async (t) => {
  const folder = await newTestFolder();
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

/** Every row the tables of an earlier schema can hold for one household, and a sign-up. */
const ROWS_BEFORE_GOOGLE = `
  INSERT INTO households VALUES ('h', 'us', 1);
  INSERT INTO caregivers VALUES ('c', 'h', 'ada@example.com', 'hash', 1);
  INSERT INTO caregivers VALUES ('d', 'h', 'bob@example.com', 'hash', 2);
  INSERT INTO sign_ups VALUES ('t1', 'eve@example.com', 'hash', 9);
  INSERT INTO sessions VALUES ('t2', 'c', 9);
  INSERT INTO password_resets VALUES ('t3', 'c', 9);
  INSERT INTO invitations VALUES ('t4', 'h', 'c', 'eve@example.com', 9);
  INSERT INTO babies VALUES ('h', 'b', 'Test Baby', NULL, 1, 1);
  INSERT INTO breast_timers VALUES ('h', 'e', 'b', 'left', 0, 1, 0, 1);
  INSERT INTO pumping_timers VALUES ('h', 'e', 1, 0, 1);
  INSERT INTO feedings (household_id, id, baby_id, updated_at_ms, change_number, caregiver_id,
      occurred_at_ms, utc_offset_mins, method, side, duration_secs)
    VALUES ('h', 'e', 'b', 1, 1, 'c', 1, 0, 'breast', 'left', 60);
  INSERT INTO diapers (household_id, id, baby_id, updated_at_ms, change_number, caregiver_id,
      occurred_at_ms, utc_offset_mins, is_wet, is_dirty)
    VALUES ('h', 'e', 'b', 1, 1, 'c', 1, 0, 1, 0);
  INSERT INTO pumpings (household_id, id, updated_at_ms, change_number, caregiver_id,
      occurred_at_ms, utc_offset_mins, duration_secs)
    VALUES ('h', 'e', 1, 1, 'c', 1, 0, 60);
  INSERT INTO weigh_ins (household_id, id, baby_id, updated_at_ms, change_number, caregiver_id,
      occurred_at_ms, utc_offset_mins, weight_grams)
    VALUES ('h', 'e', 'b', 1, 1, 'c', 1, 0, 4200);`;
const MIGRATIONS_BEFORE_GOOGLE = 3;

test('adding Google identities to a database in use keeps every row as it was', async (t) => {
  const folder = await newTestFolder();
  const path = join(folder, 'test.db');
  const everyRow = (database: Database) =>
    database
      .all("SELECT name, sql FROM sqlite_schema WHERE type = 'table' ORDER BY name")
      .filter(({ name }) => name !== 'google_identities')
      .map(({ name, sql }) => ({ sql, rows: database.all(`SELECT * FROM ${String(name)}`) }));
  const earlier = openSqliteDatabase(path);
  migrate(earlier, MIGRATIONS.slice(0, MIGRATIONS_BEFORE_GOOGLE));
  earlier.exec(ROWS_BEFORE_GOOGLE);
  const before = everyRow(earlier);
  assert.ok(before.every(({ rows }) => rows.length > 0));
  earlier.close();

  const database = openSqliteDatabase(path);
  t.after(async () => {
    database.close();
    await rm(folder, { recursive: true });
  });
  migrate(database, MIGRATIONS.slice(0, MIGRATIONS_BEFORE_GOOGLE + 1));

  assert.deepEqual(everyRow(database), before);
  database.run("INSERT INTO google_identities VALUES ('g', 'c')");
  database.run("DELETE FROM caregivers WHERE id = 'c'");
  assert.deepEqual(database.all('SELECT * FROM google_identities'), []);
});

test('a Google account belongs to one caregiver, and a caregiver has one at most', () => {
  const database = databaseWithCaregiver();
  database.run("INSERT INTO caregivers VALUES ('d', 'h', 'bob@example.test', 'hash', 1, 0)");
  const add = (google_account_id: string, caregiver_id: string) =>
    database.run('INSERT INTO google_identities VALUES (?, ?)', google_account_id, caregiver_id);

  add('g', 'c');

  assert.throws(() => add('g', 'd'), /UNIQUE/);
  assert.throws(() => add('another', 'c'), /UNIQUE/);
  assert.throws(() => add('another', 'nobody'), /FOREIGN KEY/);
});

test('every table holding household data is deleted with its household', () => {
  assert.deepEqual(tablesNotDeletedWithHousehold(migratedDatabase()), []);
});

test('the schema refuses a second owner, and the walk reports a household with none', () => {
  const database = databaseWithCaregiver();
  database.run("INSERT INTO caregivers VALUES ('d', 'h', 'bob@example.test', 'hash', 1, 0)");
  assert.deepEqual(householdsWithoutOneOwner(database), []);

  assert.throws(() => database.run('UPDATE caregivers SET is_owner = 1'), /UNIQUE/);
  assert.throws(() => database.run('UPDATE caregivers SET is_owner = 2'), /CHECK/);
  database.run('UPDATE caregivers SET is_owner = 0');
  assert.deepEqual(householdsWithoutOneOwner(database), ['h']);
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
    recipe_milk_volume_ml: '89',
    recipe_formula_scoops: '2',
  },
  diapers: { ...EVERY_ENTRYS_CONTENTS, is_wet: '0', is_dirty: '0' },
  pumpings: {
    ...EVERY_ENTRYS_CONTENTS,
    left_volume_ml: '0',
    right_volume_ml: '0',
    frozen_volume_ml: '1',
    duration_secs: '0',
  },
  weigh_ins: { ...EVERY_ENTRYS_CONTENTS, weight_grams: '1', is_clothed: '0' },
};

for (const [table, contents] of Object.entries(CONTENTS)) {
  test(`the marker of a deleted entry in ${table} may hold no contents`, () => {
    const database = databaseWithCaregiver();
    const [baby_column, baby_value] = table === 'pumpings' ? ['', ''] : ['baby_id,', "'b',"];
    database.exec(`
      INSERT INTO babies (household_id, id, updated_at_ms, change_number, name, created_at_ms)
        VALUES ('h', 'b', 1, 1, 'Test Baby', 1);
      INSERT INTO ${table} (household_id, id, ${baby_column} updated_at_ms, change_number, is_deleted)
        VALUES ('h', 'e', ${baby_value} 1, 1, 1);`);
    for (const [column, value] of Object.entries(contents)) {
      const fill = () => database.run(`UPDATE ${table} SET ${column} = ${value}`);
      assert.throws(fill, /CHECK/, column);
    }
  });
}

test('a baby has a name, and the marker of a deleted one holds nothing of it', () => {
  const database = databaseWithCaregiver();
  const add = (is_deleted: number, name: string | null, created_at_ms: number | null) =>
    database.run(
      `INSERT INTO babies
         (household_id, id, updated_at_ms, change_number, is_deleted, name, created_at_ms)
       VALUES ('h', ?, 1, ?, ?, ?, ?)`,
      ...[`b${is_deleted}`, is_deleted + 1, is_deleted, name, created_at_ms],
    );
  assert.throws(() => add(0, null, 1), /CHECK/);
  assert.throws(() => add(1, 'Test Baby', null), /CHECK/);
  assert.throws(() => add(1, null, 1), /CHECK/);
  add(0, 'Test Baby', 1);
  add(1, null, null);
  const dateMarker = () =>
    database.run("UPDATE babies SET date_of_birth = '2026-01-01' WHERE is_deleted = 1");
  assert.throws(dateMarker, /CHECK/);
  const sexMarker = () => database.run("UPDATE babies SET sex = 'male' WHERE is_deleted = 1");
  assert.throws(sexMarker, /CHECK/);
  const dueMarker = () =>
    database.run("UPDATE babies SET due_date = '2026-01-01' WHERE is_deleted = 1");
  assert.throws(dueMarker, /CHECK/);
});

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
