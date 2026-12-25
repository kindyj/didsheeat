import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';

import { MIGRATIONS } from '../migrations.ts';
import { openSqliteDatabase } from '../ports/sqlite-database.ts';
import { everythingIn, everythingInFile, serverWithEntries } from '../testing/backups.ts';
import { restoreBackup } from './index.ts';
import { backupKeeper } from './keep-backups.ts';

const DAY = '2026-01-02';
const BACKUP = `${DAY}.db`;

const failOnError = (error: unknown) => assert.fail(String(error));

/** A server whose database has been backed up, and what it held then. */
async function backedUpServer(t: TestContext) {
  const site = await serverWithEntries(t);
  const openDatabase = openSqliteDatabase;
  await backupKeeper({ ...site, openDatabase, log_error: failOnError }).check();
  const restore = (change: Partial<Parameters<typeof restoreBackup>[0]> = {}) =>
    restoreBackup({
      ...site,
      openDatabase,
      from: DAY,
      database_path: join(site.folder, 'restored', 'new.db'),
      may_replace: false,
      newest_version: MIGRATIONS.length,
      ...change,
    });
  return { ...site, restore, at_backup: everythingIn(site.database) };
}

test('a backup restores to a database with the same schema, version and rows', async (t) => {
  const { folder, restore, addFeeding, at_backup } = await backedUpServer(t);
  await addFeeding();

  const { row_counts, replaced_path } = await restore();

  assert.deepEqual(everythingInFile(join(folder, 'restored', 'new.db')), at_backup);
  assert.equal(row_counts.feedings, 1);
  assert.equal(row_counts.households, 1);
  assert.equal(replaced_path, undefined);
});

test('a backup is one ordinary file, which restores without the storage', async (t) => {
  const { folder, blobs, restore, at_backup } = await backedUpServer(t);
  const downloaded = join(folder, 'downloaded.db');
  await writeFile(downloaded, blobs.contents(BACKUP));

  await restore({ from: downloaded, storage: undefined });

  assert.deepEqual(everythingInFile(join(folder, 'restored', 'new.db')), at_backup);
});

test('does not touch a database that is there, unless told to replace it', async (t) => {
  const { database, database_path, restore, addFeeding } = await backedUpServer(t);
  await addFeeding();
  const before = everythingIn(database);
  await assert.rejects(restore({ database_path }), /There is already a file at/);
  assert.deepEqual(everythingIn(database), before);
});

test('replaces the database of a running server, and keeps what it replaced', async (t) => {
  const { database, database_path, restore, addFeeding, at_backup } = await backedUpServer(t);
  await addFeeding();
  const before = everythingIn(database);
  assert.notDeepEqual(before, at_backup);

  const { replaced_path } = await restore({ database_path, may_replace: true });

  // The server's own connection, which was open all along.
  assert.deepEqual(everythingIn(database), at_backup);
  assert.ok(replaced_path);
  assert.deepEqual(everythingInFile(replaced_path), before);
});

test('a backup that cannot be used changes nothing', async (t) => {
  const { database, database_path, folder, blobs, restore } = await backedUpServer(t);
  const before = everythingIn(database);
  const replaceLive = (change = {}) => restore({ database_path, may_replace: true, ...change });
  const whole = blobs.contents(BACKUP);

  await assert.rejects(replaceLive({ from: '2026-01-01' }), /no backup named 2026-01-01\.db/);
  await assert.rejects(replaceLive({ from: 'missing.db' }), /neither a day nor a file/);
  await assert.rejects(replaceLive({ storage: undefined }), /BACKUP_CONTAINER_URL is not set/);
  await assert.rejects(replaceLive({ newest_version: MIGRATIONS.length - 1 }), /migrations/);

  blobs.spoil(BACKUP, Buffer.from('not a database, only a line of text that is long enough'));
  await assert.rejects(replaceLive(), /not a database/);
  blobs.spoil(BACKUP, Buffer.alloc(0));
  await assert.rejects(replaceLive(), /not a database of this server/);
  blobs.spoil(BACKUP, Buffer.concat([whole.subarray(0, whole.length / 2), Buffer.alloc(4096)]));
  await assert.rejects(replaceLive());

  assert.deepEqual(everythingIn(database), before);
  assert.equal(existsSync(join(folder, 'restored')), false);
});

test('a backup holds the rows there are and nothing of those deleted before it', async (t) => {
  const { database, clock, blobs, storage } = await backedUpServer(t);
  const NOTE = 'a bottle note';
  assert.ok(blobs.contents(BACKUP).includes(NOTE));
  database.run('DELETE FROM feedings');
  clock.advance(24 * 60 * 60 * 1000);

  await backupKeeper({
    ...{ database, clock, storage },
    openDatabase: openSqliteDatabase,
    log_error: failOnError,
  }).check();

  assert.equal(blobs.contents('2026-01-03.db').includes(NOTE), false);
});
