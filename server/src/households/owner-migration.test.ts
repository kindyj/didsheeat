import assert from 'node:assert/strict';
import { test } from 'node:test';

import { migrate, MIGRATIONS } from '../migrations.ts';
import type { Database } from '../ports/index.ts';
import { openSqliteDatabase } from '../ports/sqlite-database.ts';
import { householdsWithoutOneOwner } from '../testing/schema-walk.ts';

const MIGRATIONS_BEFORE_OWNERS = 4;

/** Three households. The one who has been in each longest is neither the first row nor the first id. */
const ROWS_BEFORE_OWNERS = `
  INSERT INTO households VALUES ('shared', 'us', 1), ('alone', 'metric', 1), ('together', 'us', 1);
  INSERT INTO caregivers VALUES
    ('a', 'shared', 'ada@example.com', 'hash-a', 30),
    ('b', 'shared', 'bob@example.com', 'hash-b', 10),
    ('c', 'shared', 'cal@example.com', 'hash-c', 20),
    ('d', 'alone', 'dot@example.com', 'hash-d', 40),
    ('f', 'together', 'fay@example.com', 'hash-f', 5),
    ('e', 'together', 'eve@example.com', 'hash-e', 5);
  INSERT INTO sessions VALUES ('session', 'a', 9);
  INSERT INTO google_identities VALUES ('google-account', 'b');
  INSERT INTO babies VALUES ('shared', 'baby', 'Test Baby', NULL, 1, 1);
  INSERT INTO pumping_timers VALUES ('shared', 'timer', 1, 0, 1);
  INSERT INTO invitations VALUES
    ('from-owner', 'shared', 'b', 'gus@example.com', 9),
    ('from-another', 'shared', 'a', 'hal@example.com', 9);`;

function databaseBeforeOwners() {
  const database = openSqliteDatabase(':memory:');
  migrate(database, MIGRATIONS.slice(0, MIGRATIONS_BEFORE_OWNERS));
  database.exec(ROWS_BEFORE_OWNERS);
  return database;
}

function idsOf(database: Database, query: string) {
  return database.all(query).map((row) => Object.values(row)[0]);
}

test('the longest-standing caregiver of each household there already is becomes its owner', () => {
  const database = databaseBeforeOwners();

  migrate(database);

  assert.deepEqual(idsOf(database, 'SELECT id FROM caregivers WHERE is_owner = 1 ORDER BY id'), [
    'b',
    'd',
    'e',
  ]);
  assert.deepEqual(householdsWithoutOneOwner(database), []);
});

test('giving households an owner keeps every row but the invitations others sent', () => {
  const database = databaseBeforeOwners();
  const migrateToOwners = () =>
    migrate(database, MIGRATIONS.slice(0, MIGRATIONS_BEFORE_OWNERS + 1));
  const tables = idsOf(database, "SELECT name FROM sqlite_schema WHERE type = 'table'").filter(
    (name) => name !== 'invitations' && name !== 'caregivers',
  );
  const everyRow = () => [
    database.all('SELECT id, household_id, email, password_hash, joined_at_ms FROM caregivers'),
    ...tables.map((name) => database.all(`SELECT * FROM ${String(name)}`)),
  ];
  const before = everyRow();

  migrateToOwners();

  assert.deepEqual(everyRow(), before);
  assert.deepEqual(idsOf(database, 'SELECT token_hash FROM invitations'), ['from-owner']);
});

test('a database with nobody in it gets no owner and no error', () => {
  const database = openSqliteDatabase(':memory:');
  migrate(database, MIGRATIONS.slice(0, MIGRATIONS_BEFORE_OWNERS));
  migrate(database);
  assert.deepEqual(database.all('SELECT * FROM caregivers'), []);
});
