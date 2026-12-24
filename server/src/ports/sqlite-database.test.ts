import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';

import { openSqliteDatabase } from './sqlite-database.ts';

function databaseWithNumbers() {
  const database = openSqliteDatabase(':memory:');
  database.exec('CREATE TABLE numbers (n INTEGER) STRICT; CREATE TABLE others (n INTEGER) STRICT;');
  const add = (n: number) => database.run('INSERT INTO numbers VALUES (?)', n);
  const count = () => database.all('SELECT n FROM numbers').length;
  return { database, add, count };
}

/** Starts another process that holds the write lock of the database at `path`. */
async function holdWriteLock(t: TestContext, path: string) {
  const holder = spawn(
    process.execPath,
    ['--import', 'tsx', join(import.meta.dirname, '..', 'testing', 'hold-write-lock.ts'), path],
    { stdio: ['pipe', 'pipe', 'inherit'] },
  );
  const exited = once(holder, 'exit');
  t.after(async () => {
    holder.kill();
    await exited;
  });
  await once(holder.stdout, 'data');
  return { letGoSoon: () => holder.stdin.write('let go\n'), exited };
}

test('a write waits for another connection to let go of its lock', async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'didsheeat-lock-'));
  const path = join(folder, 'locked.db');
  const database = openSqliteDatabase(path);
  const impatient = openSqliteDatabase(path);
  t.after(async () => {
    database.close();
    impatient.close();
    await rm(folder, { recursive: true, maxRetries: 5 });
  });
  database.exec('CREATE TABLE numbers (n INTEGER) STRICT');
  impatient.exec('PRAGMA busy_timeout = 0');
  const holder = await holdWriteLock(t, path);
  assert.throws(() => impatient.run('INSERT INTO numbers VALUES (2)'), /database is locked/);

  holder.letGoSoon();
  database.run('INSERT INTO numbers VALUES (2)');

  assert.deepEqual(
    database.all('SELECT n FROM numbers ORDER BY rowid').map((row) => row.n),
    [1, 2],
  );
  assert.deepEqual(await holder.exited, [0, null]);
});

test('the wait for a lock is five seconds', () => {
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
