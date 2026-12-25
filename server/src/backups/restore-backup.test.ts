import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readdir, readFile, truncate, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';

import { MIGRATIONS } from '../migrations.ts';
import { openSqliteDatabase } from '../ports/sqlite-database.ts';
import {
  addTokens,
  everythingIn,
  everythingInFile,
  serverWithEntries,
  TOKEN_TABLES,
  withoutTokens,
} from '../testing/backups.ts';
import { countRows, quoted } from './check-database.ts';
import { restoreBackup } from './index.ts';
import { backupKeeper } from './keep-backups.ts';

const BACKUP = '2026-01-02.db';

const failOnError = (error: unknown) => assert.fail(String(error));

/** A server whose database has been backed up, the downloaded backup, and what it held then. */
async function backedUpServer(t: TestContext) {
  const site = await serverWithEntries(t);
  addTokens(site.database);
  const openDatabase = openSqliteDatabase;
  await backupKeeper({ ...site, log_error: failOnError }).check();
  const backup_path = join(site.folder, 'downloaded.db');
  await writeFile(backup_path, site.blobs.contents(BACKUP));
  const restore = (change: Partial<Parameters<typeof restoreBackup>[0]> = {}) =>
    restoreBackup({
      backup_path,
      database_path: join(site.folder, 'restored', 'new.db'),
      may_replace: false,
      migrations: MIGRATIONS,
      clock: site.clock,
      openDatabase,
      ...change,
    });
  return { ...site, backup_path, restore, at_backup: everythingIn(site.database) };
}

test('a backup restores to the same schema, version and rows, without sessions and links', async (t) => {
  const { folder, backup_path, restore, addFeeding, at_backup } = await backedUpServer(t);
  for (const table of TOKEN_TABLES) assert.ok(at_backup.rows[table]?.length, table);
  assert.deepEqual(everythingInFile(backup_path), at_backup);
  await addFeeding();

  const { row_counts, emptied_tables, replaced_path } = await restore();

  assert.deepEqual(everythingInFile(join(folder, 'restored', 'new.db')), withoutTokens(at_backup));
  assert.deepEqual(emptied_tables, TOKEN_TABLES);
  assert.equal(row_counts.feedings, 1);
  assert.equal(row_counts.sessions, 0);
  assert.equal(replaced_path, undefined);
  assert.deepEqual(everythingInFile(backup_path), at_backup);
});

test('does not touch a database that is there, unless told to replace it', async (t) => {
  const { database, database_path, restore, addFeeding } = await backedUpServer(t);
  await addFeeding();
  const before = everythingIn(database);
  await assert.rejects(restore({ database_path }), /There is already a file at/);
  assert.deepEqual(everythingIn(database), before);
});

test('replaces a database that no server has open, and keeps what it replaced', async (t) => {
  const { database, folder, restore, addFeeding, at_backup } = await backedUpServer(t);
  await addFeeding();
  const before = everythingIn(database);
  assert.notDeepEqual(before, at_backup);
  const database_path = join(folder, 'closed.db');
  await database.copyTo(database_path);

  const { replaced_path } = await restore({ database_path, may_replace: true });

  assert.deepEqual(everythingInFile(database_path), withoutTokens(at_backup));
  assert.ok(replaced_path);
  assert.deepEqual(everythingInFile(replaced_path), before);
});

test('replaces a file that SQLite cannot read, and keeps it and its journal as they were', async (t) => {
  const { folder, restore, at_backup } = await backedUpServer(t);
  const database_path = join(folder, 'damaged.db');
  await writeFile(database_path, 'not a database at all');
  await writeFile(`${database_path}-journal`, 'half a journal');

  const { replaced_path } = await restore({ database_path, may_replace: true });

  assert.deepEqual(everythingInFile(database_path), withoutTokens(at_backup));
  assert.equal(await readFile(`${replaced_path}`, 'utf8'), 'not a database at all');
  assert.equal(await readFile(`${replaced_path}-journal`, 'utf8'), 'half a journal');
  assert.equal(existsSync(`${database_path}-journal`), false);
});

test('a restored file that is not right is never put in place', async (t) => {
  const { folder, restore } = await backedUpServer(t);
  const database_path = join(folder, 'closed.db');
  await writeFile(database_path, 'the old one');
  const openDatabase = (path: string) => {
    const database = openSqliteDatabase(path);
    const copyTo = async (copy_path: string) => {
      await database.copyTo(copy_path);
      if (copy_path.startsWith(database_path)) await truncate(copy_path, 8192);
    };
    return { ...database, copyTo };
  };

  await assert.rejects(
    restore({ database_path, may_replace: true, openDatabase }),
    /The restored database, .+ cannot be used/,
  );

  assert.equal(await readFile(database_path, 'utf8'), 'the old one');
  const left = (await readdir(folder)).filter((name) => name.startsWith('closed.db'));
  assert.deepEqual(left, ['closed.db']);
});

const HOSTILE_NAME = 'x"; DELETE FROM households; --';

test('a backup with a table this server does not know is refused, whatever its name', async (t) => {
  const { backup_path, restore } = await backedUpServer(t);
  const backup = openSqliteDatabase(backup_path);
  backup.exec(`CREATE TABLE ${quoted(HOSTILE_NAME)} (token_hash TEXT)`);
  const before = everythingIn(backup);
  backup.close();
  await assert.rejects(restore(), /does not have the tables of this server/);
  assert.deepEqual(everythingInFile(backup_path), before);
});

test('a name with a quote in it is still only a name', () => {
  const database = openSqliteDatabase(':memory:');
  database.exec("CREATE TABLE households (id TEXT); INSERT INTO households VALUES ('one')");
  database.exec(`CREATE TABLE ${quoted(HOSTILE_NAME)} (id TEXT)`);
  assert.deepEqual(countRows(database, [HOSTILE_NAME, 'households']), {
    [HOSTILE_NAME]: 0,
    households: 1,
  });
  database.close();
});

test('a backup with rows that refer to nothing is refused', async (t) => {
  const { backup_path, restore } = await backedUpServer(t);
  const backup = openSqliteDatabase(backup_path);
  backup.exec('PRAGMA foreign_keys = OFF; DELETE FROM households');
  backup.close();
  await assert.rejects(restore(), /rows that refer to nothing/);
});

test('a backup that cannot be used changes nothing', async (t) => {
  const { database, database_path, folder, backup_path, blobs, restore } = await backedUpServer(t);
  const before = everythingIn(database);
  const replaceLive = (change = {}) => restore({ database_path, may_replace: true, ...change });
  const whole = blobs.contents(BACKUP);

  await assert.rejects(replaceLive({ backup_path: 'missing.db' }), /There is no file at missing/);
  await assert.rejects(replaceLive({ migrations: MIGRATIONS.slice(0, -1) }), /migrations/);

  await writeFile(backup_path, 'not a database, only a line of text that is long enough');
  await assert.rejects(
    replaceLive(),
    /The backup, .+downloaded\.db, cannot be used: file is not a database/,
  );
  await writeFile(backup_path, '');
  await assert.rejects(replaceLive(), /not a database of this server/);
  await writeFile(
    backup_path,
    Buffer.concat([whole.subarray(0, whole.length / 2), Buffer.alloc(4096)]),
  );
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
    log_error: failOnError,
  }).check();

  assert.equal(blobs.contents('2026-01-03.db').includes(NOTE), false);
});
