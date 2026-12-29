import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';

import type { Database } from '../ports/index.ts';
import { openSqliteDatabase } from '../ports/sqlite-database.ts';
import { everythingIn, rewriteSchema, serverWithEntries } from '../testing/backups.ts';
import { leftInTemporaryFolder } from '../testing/test-folder.ts';
import { startBackups } from './index.ts';
import { backupKeeper } from './keep-backups.ts';

const HOUR_MS = 60 * 60 * 1000;
const TODAY = '2026-01-02.db';
const STORAGE_DOWN = /Backup storage could not be used: it could not be reached \(ECONNREFUSED\)/;
const NO_RECENT_BACKUP = /NO RECENT BACKUP/;

async function keeperWithEntries(t: TestContext) {
  const site = await serverWithEntries(t);
  const logged_errors: unknown[] = [];
  const start = () =>
    backupKeeper({
      ...site,
      log_error: (error) => logged_errors.push(error),
    });
  /** What was logged since this was last called. */
  const newErrors = () => logged_errors.splice(0).map(String);
  return { ...site, keeper: start(), start, newErrors };
}

test('takes one backup a day, however often it checks', async (t) => {
  const { keeper, blobs, clock, newErrors } = await keeperWithEntries(t);
  assert.equal(keeper.isRecent(), false);

  await keeper.check();
  await keeper.check();
  assert.deepEqual(blobs.names(), [TODAY]);
  assert.equal(keeper.isRecent(), true);

  clock.advance(24 * HOUR_MS);
  await keeper.check();
  assert.deepEqual(blobs.names(), [TODAY, '2026-01-03.db']);
  assert.deepEqual(newErrors(), []);
});

test('a second check does not start while one is under way', async (t) => {
  const { keeper, storage, blobs, newErrors } = await keeperWithEntries(t);
  let listings = 0;
  const { list } = storage;
  storage.list = (signal) => {
    listings += 1;
    return list(signal);
  };
  await Promise.all([keeper.check(), keeper.check()]);
  assert.equal(listings, 1);
  assert.deepEqual(blobs.names(), [TODAY]);
  assert.deepEqual(newErrors(), []);
});

test('the last backup is recent for two days and no longer, and then every check says so', async (t) => {
  const { keeper, blobs, clock, newErrors } = await keeperWithEntries(t);
  await keeper.check();
  blobs.goDown();

  clock.advance(48 * HOUR_MS);
  assert.equal(keeper.isRecent(), true);
  clock.advance(1);
  assert.equal(keeper.isRecent(), false);

  for (const times_warned of [1, 2]) {
    await keeper.check();
    const [cause = '', warning = '', ...others] = newErrors();
    assert.match(cause, STORAGE_DOWN);
    assert.match(warning, NO_RECENT_BACKUP, `warning ${times_warned}`);
    assert.deepEqual(others, []);
  }
});

test('a storage that cannot be read counts as no backup until it can be', async (t) => {
  const { keeper, blobs, newErrors } = await keeperWithEntries(t);
  await keeper.check();

  blobs.goDown();
  await keeper.check();
  assert.equal(keeper.isRecent(), false);
  assert.equal(newErrors().length, 2);

  blobs.comeBack();
  await keeper.check();
  assert.equal(keeper.isRecent(), true);
  assert.deepEqual(blobs.names(), [TODAY]);
});

test("after a restart, a server that cannot take today's backup still knows of yesterday's", async (t) => {
  const { keeper, start, storage, blobs, clock, newErrors } = await keeperWithEntries(t);
  await keeper.check();
  clock.advance(24 * HOUR_MS);

  storage.upload = () => Promise.reject(new Error('no room'));
  const restarted = start();
  assert.equal(restarted.isRecent(), false);
  await restarted.check();
  assert.equal(restarted.isRecent(), true);
  assert.deepEqual(newErrors(), ['Error: no room']);

  clock.advance(24 * HOUR_MS + 1);
  await restarted.check();
  assert.equal(restarted.isRecent(), false);
  assert.match(newErrors().join(), NO_RECENT_BACKUP);
  assert.deepEqual(blobs.names(), [TODAY]);
});

test('a backup that has gone from the storage is not counted, and is taken again', async (t) => {
  const { keeper, blobs, storage, clock, newErrors } = await keeperWithEntries(t);
  await keeper.check();
  blobs.remove(TODAY);

  const { upload } = storage;
  storage.upload = () => Promise.reject(new Error('no room'));
  await keeper.check();
  assert.equal(keeper.isRecent(), false);
  assert.match(newErrors().join(), NO_RECENT_BACKUP);

  storage.upload = upload;
  clock.advance(HOUR_MS);
  await keeper.check();
  assert.equal(keeper.isRecent(), true);
  assert.deepEqual(blobs.names(), [TODAY]);
});

for (const { name, size_bytes, age_ms = 0 } of [
  { name: 'notes.txt', size_bytes: 4096 },
  { name: TODAY, size_bytes: 0 },
  { name: TODAY, size_bytes: 511 },
  { name: TODAY, size_bytes: 4096, age_ms: -60_000 },
  { name: TODAY, size_bytes: 4096, age_ms: 24 * HOUR_MS },
  { name: '2026-01-01.db', size_bytes: 4096 },
]) {
  test(`${name} of ${size_bytes} bytes, ${age_ms} ms old, is no backup, and one is taken beside it`, async (t) => {
    const { keeper, storage, blobs, clock, newErrors } = await keeperWithEntries(t);
    blobs.put(name, size_bytes, new Date(clock.now().getTime() - age_ms));
    const { upload } = storage;
    storage.upload = () => Promise.reject(new Error('no room'));
    await keeper.check();
    assert.equal(keeper.isRecent(), false);
    assert.match(newErrors().join(), NO_RECENT_BACKUP);

    storage.upload = upload;
    clock.advance(HOUR_MS);
    if (age_ms < 0) blobs.put(name, size_bytes, new Date(clock.now().getTime() - age_ms));
    await keeper.check();
    const taken = name === TODAY ? '2026-01-02-2.db' : TODAY;
    assert.deepEqual(blobs.names(), [name, taken]);
    assert.equal(keeper.isRecent(), true);

    await keeper.check();
    assert.equal(blobs.names().length, 2);
    assert.deepEqual(newErrors(), []);
  });
}

test('the newest backup is the one that counts, wherever it is in the list', async (t) => {
  const { storage, start, clock } = await keeperWithEntries(t);
  const saved = [10, 60].map((hours) => {
    const saved_at = new Date(clock.now().getTime() - hours * HOUR_MS);
    return { name: `${saved_at.toISOString().slice(0, 10)}.db`, saved_at, size_bytes: 4096 };
  });
  storage.upload = () => Promise.reject(new Error('no room'));
  for (const list of [saved, saved.toReversed()]) {
    storage.list = () => Promise.resolve(list);
    const keeper = start();
    await keeper.check();
    assert.equal(keeper.isRecent(), true);
  }
});

test('after a failure it looks at every check, but copies again only after an hour', async (t) => {
  const { keeper, database, storage, clock, blobs, newErrors } = await keeperWithEntries(t);
  let copies = 0;
  const { copyTo } = database;
  database.copyTo = (...values) => {
    copies += 1;
    return copyTo(...values);
  };
  const { upload } = storage;
  storage.upload = () => Promise.reject(new Error('no room'));
  await keeper.check();
  clock.advance(HOUR_MS - 1);
  await keeper.check();
  assert.equal(copies, 1);
  assert.equal(newErrors().filter((line) => NO_RECENT_BACKUP.test(line)).length, 2);

  clock.advance(1);
  await keeper.check();
  assert.equal(copies, 2);
  storage.upload = upload;
  clock.advance(HOUR_MS);
  await keeper.check();
  assert.deepEqual(blobs.names(), [TODAY]);
});

const SPOILED: { name: string; spoil: (copy: Database) => void; reason: RegExp }[] = [
  {
    name: 'holds nothing',
    spoil: (copy) => dropEverything(copy),
    reason: /does not have the schema of this server/,
  },
  {
    name: 'has a table with another definition',
    spoil: (copy) =>
      copy.exec(rewriteSchema("sql = replace(sql, 'ON DELETE SET NULL', 'ON DELETE CASCADE')")),
    reason: /does not have the schema of this server/,
  },
  {
    name: 'breaks a rule of its own schema',
    spoil: (copy) =>
      copy.exec(
        "PRAGMA ignore_check_constraints = ON; UPDATE households SET display_units = 'stone'",
      ),
    reason: /The database file is damaged/,
  },
  {
    name: 'has rows that refer to nothing',
    spoil: (copy) => copy.exec('PRAGMA foreign_keys = OFF; DELETE FROM households'),
    reason: /rows that refer to nothing/,
  },
];
for (const { name, spoil, reason } of SPOILED) {
  test(`a copy that ${name} is not sent`, async (t) => {
    const { keeper, database, blobs, newErrors } = await keeperWithEntries(t);
    const { copyTo } = database;
    database.copyTo = async (path, signal) => {
      await copyTo(path, signal);
      const copy = openSqliteDatabase(path);
      spoil(copy);
      copy.close();
    };
    await keeper.check();
    assert.deepEqual(blobs.names(), []);
    assert.equal(keeper.isRecent(), false);
    assert.match(newErrors()[0] ?? '', reason);
  });
}

function dropEverything(database: Database) {
  database.exec('PRAGMA foreign_keys = OFF');
  const tables = database.all(
    "SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT GLOB 'sqlite_*'",
  );
  for (const { name } of tables) database.exec(`DROP TABLE ${String(name)}`);
}

for (const moment of ['copyTo', 'upload'] as const) {
  test(`told to stop during ${moment}, it leaves nothing behind and logs nothing`, async (t) => {
    const { keeper, database, storage, blobs, newErrors } = await keeperWithEntries(t);
    const reached = Promise.withResolvers<void>();
    const untilStopped = (signal: AbortSignal | undefined) =>
      new Promise<void>((_resolve, reject) => {
        signal?.addEventListener('abort', () => reject(signal.reason));
        reached.resolve();
      });
    if (moment === 'copyTo') database.copyTo = (_path, signal) => untilStopped(signal);
    else storage.upload = (_name, _path, signal) => untilStopped(signal);

    void keeper.check();
    await reached.promise;
    assert.equal(leftInTemporaryFolder().length, 1);
    await keeper.stop();

    assert.deepEqual(leftInTemporaryFolder(), []);
    assert.deepEqual(blobs.names(), []);
    assert.deepEqual(newErrors(), []);
    await keeper.check();
    assert.deepEqual(blobs.names(), []);
  });
}

test('told to stop while the copy is checked, it leaves nothing behind', async (t) => {
  const { keeper, database, blobs, newErrors } = await keeperWithEntries(t);
  const { copyTo } = database;
  const copied = Promise.withResolvers<void>();
  database.copyTo = async (...values) => {
    await copyTo(...values);
    copied.resolve();
  };
  void keeper.check();
  await copied.promise;
  await new Promise(setImmediate);
  await keeper.stop();
  assert.deepEqual(leftInTemporaryFolder(), []);
  assert.deepEqual(blobs.names(), []);
  assert.deepEqual(newErrors(), []);
});

test('what was cut off left behind is deleted at the next start, and nothing else', async (t) => {
  const { database, clock } = await keeperWithEntries(t);
  const ended = spawnSync(process.execPath, ['--version'], { timeout: 60_000 }).pid;
  const deleted = [
    `didsheeat-backup-${process.pid}-test00`,
    `didsheeat-backup-${ended}-test00`,
    `didsheeat-restore-${ended}-test00`,
  ];
  const kept = [
    // A process that is running.
    `didsheeat-backup-${process.ppid}-test00`,
    `didsheeat-backup-${ended}-test000`,
    `didsheeat-backup-${ended}-test00.db`,
    `my-didsheeat-backup-${ended}-test00`,
  ];
  const kept_file = join(tmpdir(), `didsheeat-backup-${ended}-file00`);
  const pathOf = (name: string) => join(tmpdir(), name);
  const paths = [...[...deleted, ...kept].map(pathOf), kept_file];
  t.after(() => Promise.all(paths.map((path) => rm(path, { recursive: true, force: true }))));
  for (const name of [...deleted, ...kept]) await mkdir(pathOf(name));
  await writeFile(kept_file, '');

  startBackups({
    ...{ database, clock, storage: undefined },
    log_error: (error) => assert.fail(String(error)),
  });

  assert.deepEqual(deleted.map(pathOf).filter(existsSync), []);
  assert.deepEqual(
    [...kept.map(pathOf), kept_file].filter((path) => !existsSync(path)),
    [],
  );
});

test('taking a backup leaves the database as it was', async (t) => {
  const { keeper, database, newErrors } = await keeperWithEntries(t);
  const before = everythingIn(database);
  await keeper.check();
  assert.deepEqual(everythingIn(database), before);
  assert.deepEqual(newErrors(), []);
});

test('with nowhere to keep them, no backups are taken and none is recent', async (t) => {
  const { database, clock } = await keeperWithEntries(t);
  const { isRecent, description } = startBackups({
    database,
    clock,
    storage: undefined,
    log_error: (error) => assert.fail(String(error)),
  });
  assert.equal(isRecent(), false);
  assert.match(description, /NO BACKUPS are taken/);
});

test('checks as it starts, and again every 15 minutes', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const { database, clock } = await keeperWithEntries(t);
  let checks = 0;
  const list = () => {
    checks += 1;
    return Promise.resolve([{ name: TODAY, saved_at: clock.now(), size_bytes: 4096 }]);
  };
  startBackups({
    database,
    clock,
    storage: { list, upload: assert.fail },
    log_error: (error) => assert.fail(String(error)),
  });
  assert.equal(checks, 1);
  await new Promise(setImmediate);
  t.mock.timers.tick(15 * 60 * 1000 - 1);
  assert.equal(checks, 1);
  t.mock.timers.tick(1);
  assert.equal(checks, 2);
});
