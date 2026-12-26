import assert from 'node:assert/strict';
import { test } from 'node:test';

import { openSqliteDatabase } from './ports/sqlite-database.ts';
import { reasonOf } from './reason-of.ts';

test("an error of SQLite's is printed without control characters", () => {
  const database = openSqliteDatabase(':memory:');
  assert.throws(
    () => database.exec('SELECT * FROM "a\u001b[2J\r\nRESTORED\u202e"'),
    (error) => {
      assert.ok(String(error).includes('\u001b'));
      assert.equal(reasonOf(error), 'no such table: a [2J RESTORED ');
      return true;
    },
  );
  database.close();
});

test('a message of our own keeps its lines', () => {
  assert.equal(reasonOf(new Error('one\ntwo')), 'one\ntwo');
});
