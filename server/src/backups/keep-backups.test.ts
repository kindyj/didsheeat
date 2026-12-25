import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';

import { openSqliteDatabase } from '../ports/sqlite-database.ts';
import { everythingIn, serverWithEntries } from '../testing/backups.ts';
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
      openDatabase: openSqliteDatabase,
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
  const { keeper, blobs, newErrors } = await keeperWithEntries(t);
  await Promise.all([keeper.check(), keeper.check()]);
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
  const { keeper, blobs, storage, newErrors } = await keeperWithEntries(t);
  await keeper.check();
  blobs.remove(TODAY);

  const { upload } = storage;
  storage.upload = () => Promise.reject(new Error('no room'));
  await keeper.check();
  assert.equal(keeper.isRecent(), false);
  assert.match(newErrors().join(), NO_RECENT_BACKUP);

  storage.upload = upload;
  await keeper.check();
  assert.equal(keeper.isRecent(), true);
  assert.deepEqual(blobs.names(), [TODAY]);
});

test('a file with another name is not counted as a backup', async (t) => {
  const { keeper, storage, blobs } = await keeperWithEntries(t);
  blobs.put('notes.txt');
  storage.upload = () => Promise.reject(new Error('no room'));
  await keeper.check();
  assert.equal(keeper.isRecent(), false);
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
    openDatabase: () => assert.fail('opened a copy'),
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
    return Promise.resolve([{ name: TODAY, saved_at: clock.now() }]);
  };
  startBackups({
    database,
    clock,
    storage: { list, upload: assert.fail },
    openDatabase: assert.fail,
    log_error: (error) => assert.fail(String(error)),
  });
  assert.equal(checks, 1);
  await new Promise(setImmediate);
  t.mock.timers.tick(15 * 60 * 1000 - 1);
  assert.equal(checks, 1);
  t.mock.timers.tick(1);
  assert.equal(checks, 2);
});
