import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';

import { openSqliteDatabase } from './sqlite-database.ts';
import { systemClock } from './system-clock.ts';
import { newTestFolder } from '../testing/test-folder.ts';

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
  /** Tells the holder to let go, and answers with the time at which it did. */
  const letGoSoon = () => {
    const released = once(holder.stdout, 'data');
    holder.stdin.write('let go\n');
    return released.then(([line]) => Number(line));
  };
  return { letGoSoon, exited };
}

test('a write waits for another connection to let go of its lock', async (t) => {
  const folder = await newTestFolder();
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

  const releasing = holder.letGoSoon();
  const started_at_ms = systemClock.now().getTime();
  database.run('INSERT INTO numbers VALUES (2)');
  const released_at_ms = await releasing;

  assert.ok(
    started_at_ms < released_at_ms,
    `the write started ${started_at_ms - released_at_ms} ms after the lock was let go`,
  );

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

test('a transaction SQLite has already undone fails with the error that undid it', () => {
  const { database, add, count } = databaseWithNumbers();
  database.exec(`CREATE TRIGGER refuse BEFORE INSERT ON others
    BEGIN SELECT RAISE(ROLLBACK, 'refused by the trigger'); END`);
  assert.throws(
    () =>
      database.transaction(() => {
        add(1);
        database.run('INSERT INTO others VALUES (2)');
      }),
    { message: 'refused by the trigger' },
  );
  assert.equal(count(), 0);
  database.transaction(() => add(3));
  assert.equal(count(), 1);
});

test('a transaction whose commit fails keeps nothing, and the next one works', () => {
  const { database, add, count } = databaseWithNumbers();
  database.exec(`CREATE TABLE parents (id INTEGER PRIMARY KEY) STRICT;
    CREATE TABLE children (parent_id INTEGER REFERENCES parents DEFERRABLE INITIALLY DEFERRED) STRICT`);
  assert.throws(
    () =>
      database.transaction(() => {
        add(1);
        database.run('INSERT INTO children VALUES (9)');
      }),
    /FOREIGN KEY/,
  );
  assert.equal(count(), 0);
  database.transaction(() => add(3));
  assert.equal(count(), 1);
});

test('a transaction that cannot be undone reports that and the error before it', () => {
  const { database } = databaseWithNumbers();
  const failure = new Error('stop');
  assert.throws(
    () =>
      database.transaction(() => {
        database.close();
        throw failure;
      }),
    (error) => {
      assert.ok(error instanceof AggregateError);
      assert.equal(error.errors[0], failure);
      assert.match(String(error.errors[1]), /not open/);
      return true;
    },
  );
});

/** A database file with 2,000 rows, more than is copied in one step. */
async function databaseFile(t: TestContext) {
  const folder = await newTestFolder();
  const source_path = join(folder, 'source.db');
  const database = openSqliteDatabase(source_path);
  const copy_path = join(folder, 'copy.db');
  t.after(async () => {
    database.close();
    await rm(folder, { recursive: true, maxRetries: 5 });
  });
  database.exec('CREATE TABLE lines (line TEXT) STRICT');
  database.transaction(() => {
    for (let n = 0; n < 2000; n += 1) {
      database.run('INSERT INTO lines VALUES (?)', String(n).padEnd(1000, '.'));
    }
  });
  const rowsInCopy = () => {
    const copy = openSqliteDatabase(copy_path);
    try {
      assert.equal(copy.get('PRAGMA integrity_check')?.integrity_check, 'ok');
      return copy.all('SELECT line FROM lines ORDER BY rowid');
    } finally {
      copy.close();
    }
  };
  return { database, source_path, copy_path, rowsInCopy };
}

test('a copy made while the database is written to holds whole transactions only', async (t) => {
  const { database, copy_path, rowsInCopy } = await databaseFile(t);
  let is_copied = false;
  const copying = database.copyTo(copy_path).finally(() => (is_copied = true));
  while (!is_copied) {
    database.transaction(() => {
      database.run("INSERT INTO lines VALUES ('one of two')");
      database.run("INSERT INTO lines VALUES ('two of two')");
    });
    await new Promise(setImmediate);
  }
  await copying;
  const copied_rows = rowsInCopy().length;
  assert.ok(copied_rows >= 2000 && copied_rows % 2 === 0, `${copied_rows} rows`);
});

test('a copy started in the middle of a transaction waits for its end', async (t) => {
  const { database, copy_path, rowsInCopy } = await databaseFile(t);
  database.exec("BEGIN IMMEDIATE; INSERT INTO lines VALUES ('soon kept')");
  const copying = database.copyTo(copy_path);
  for (let turn = 0; turn < 10; turn += 1) await new Promise(setImmediate);
  database.exec('COMMIT');
  await copying;
  assert.equal(rowsInCopy().length, 2001);
});

test('a copy that is told to stop does, and its database can then be closed', async (t) => {
  const { source_path, copy_path } = await databaseFile(t);
  const stopping = new AbortController();
  const database = openSqliteDatabase(source_path);
  const copying = database.copyTo(copy_path, stopping.signal);
  stopping.abort();
  await assert.rejects(copying, { name: 'AbortError' });
  database.close();
});

test('a copy replaces a database that another connection has open, which then reads it', async (t) => {
  const { database, copy_path } = await databaseFile(t);
  const other = openSqliteDatabase(copy_path);
  other.exec("CREATE TABLE lines (line TEXT) STRICT; INSERT INTO lines VALUES ('old')");
  assert.equal(other.all('SELECT line FROM lines').length, 1);

  await database.copyTo(copy_path);

  assert.deepEqual(
    other.all('SELECT line FROM lines ORDER BY rowid'),
    database.all('SELECT line FROM lines ORDER BY rowid'),
  );
  other.close();
});
