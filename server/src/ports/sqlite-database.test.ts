import assert from 'node:assert/strict';
import { test } from 'node:test';

import { openSqliteDatabase } from './sqlite-database.ts';

function databaseWithNumbers() {
  const database = openSqliteDatabase(':memory:');
  database.exec('CREATE TABLE numbers (n INTEGER) STRICT; CREATE TABLE others (n INTEGER) STRICT;');
  const add = (n: number) => database.run('INSERT INTO numbers VALUES (?)', n);
  const count = () => database.all('SELECT n FROM numbers').length;
  return { database, add, count };
}

test('a write waits for another process to finish its own', () => {
  const { database } = databaseWithNumbers();
  assert.equal(database.get('PRAGMA busy_timeout')?.timeout, 5000);
});

test('a transaction keeps every write and returns what the work returned', () => {
  const { database, add, count } = databaseWithNumbers();
  const returned = database.transaction(() => {
    add(1);
    add(2);
    return 'done';
  });
  assert.equal(returned, 'done');
  assert.equal(count(), 2);
});

test('a transaction that throws keeps nothing, and the next one works', () => {
  const { database, add, count } = databaseWithNumbers();
  assert.throws(
    () =>
      database.transaction(() => {
        add(1);
        throw new Error('stop');
      }),
    /stop/,
  );
  assert.equal(count(), 0);
  database.transaction(() => add(3));
  assert.equal(count(), 1);
});

test('a transaction refuses work that returns a promise, and keeps nothing', () => {
  const { database, add, count } = databaseWithNumbers();
  assert.throws(() => database.transaction(async () => add(1)), /synchronous/);
  assert.equal(count(), 0);
});
