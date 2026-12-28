import assert from 'node:assert/strict';
import { test } from 'node:test';

import { migrate, MIGRATIONS } from '../migrations.ts';
import type { Database } from '../ports/index.ts';
import { openSqliteDatabase } from '../ports/sqlite-database.ts';

const MIGRATIONS_BEFORE_DUE_DATE = 10;

const ROWS_BEFORE_DUE_DATE = `
  INSERT INTO households VALUES ('h', 'us', 1);
  INSERT INTO babies
      (household_id, id, updated_at_ms, change_number, name, date_of_birth, sex, created_at_ms)
    VALUES ('h', 'b', 1, 1, 'Test Baby', '2026-01-31', 'female', 1);
  INSERT INTO babies (household_id, id, updated_at_ms, change_number, is_deleted)
    VALUES ('h', 'deleted', 1, 2, 1);`;

const everyBaby = (database: Database) =>
  database.all('SELECT * FROM babies ORDER BY change_number').map((row) => ({ ...row }));

test('a baby or marker saved before keeps every part, and has no due date', () => {
  const database = openSqliteDatabase(':memory:');
  migrate(database, MIGRATIONS.slice(0, MIGRATIONS_BEFORE_DUE_DATE));
  database.exec(ROWS_BEFORE_DUE_DATE);
  const before = everyBaby(database);

  migrate(database, MIGRATIONS.slice(0, MIGRATIONS_BEFORE_DUE_DATE + 1));

  assert.equal(before.length, 2);
  assert.deepEqual(
    everyBaby(database),
    before.map((row) => ({ ...row, due_date: null })),
  );
});
