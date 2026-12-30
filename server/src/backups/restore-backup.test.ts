import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readdir, readFile, truncate, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';

import { migrate, MIGRATIONS } from '../migrations.ts';
import type { Database } from '../ports/index.ts';
import { openSqliteDatabase } from '../ports/sqlite-database.ts';
import { BACKUP, backedUpServer, failOnError } from '../testing/backed-up-server.ts';
import {
  alterTables,
  everythingIn,
  everythingInFile,
  inDatabaseFile,
  rewriteDatabaseFile,
  TOKEN_TABLES,
  withoutTokens,
} from '../testing/backups.ts';
import { checkUsable, countRows, quoted } from './check-database.ts';
import { backupKeeper } from './keep-backups.ts';

test('a backup restores to the same schema, version and rows, without sessions and links', async (t) => {
  const { folder, backup_path, restore, addFeeding, at_backup } = await backedUpServer(t);
  for (const table of TOKEN_TABLES) assert.ok(at_backup.rows[table]?.length, table);
  assert.deepEqual(everythingInFile(backup_path), at_backup);
  await addFeeding();

  const { row_counts, emptied_tables, kept_path } = await restore();

  assert.deepEqual(everythingInFile(join(folder, 'restored', 'new.db')), withoutTokens(at_backup));
  assert.deepEqual(emptied_tables, TOKEN_TABLES);
  assert.equal(row_counts.feedings, 1);
  assert.equal(row_counts.sessions, 0);
  assert.equal(kept_path, undefined);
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

  const { kept_path } = await restore({ database_path, may_replace: true });

  assert.deepEqual(everythingInFile(database_path), withoutTokens(at_backup));
  assert.ok(kept_path);
  assert.deepEqual(everythingInFile(kept_path), before);
});

test('replaces a file that SQLite cannot read, and keeps it and its journal as they were', async (t) => {
  const { folder, restore, at_backup } = await backedUpServer(t);
  const database_path = join(folder, 'damaged.db');
  await writeFile(database_path, 'not a database at all');
  await writeFile(`${database_path}-journal`, 'half a journal');

  const { kept_path } = await restore({ database_path, may_replace: true });

  assert.deepEqual(everythingInFile(database_path), withoutTokens(at_backup));
  assert.equal(await readFile(`${kept_path}`, 'utf8'), 'not a database at all');
  assert.equal(await readFile(`${kept_path}-journal`, 'utf8'), 'half a journal');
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
  await assert.rejects(restore(), /does not have the schema of this server/);
  assert.deepEqual(everythingInFile(backup_path), before);
});

const execute = (sql: string) => (path: string) =>
  inDatabaseFile(path, (backup) => backup.exec(sql));

for (const { name, change } of [
  { name: 'an extra column', change: execute('ALTER TABLE babies ADD COLUMN more TEXT') },
  { name: 'an extra index', change: execute('CREATE INDEX more ON babies (household_id)') },
  { name: 'a missing index', change: execute('DROP INDEX feedings_by_baby') },
  { name: 'an altered table', change: alterTables },
  {
    name: 'a trigger under a name of SQLite',
    change: (path: string) => {
      execute('CREATE TRIGGER sqliteXmore AFTER DELETE ON sessions BEGIN DELETE FROM babies; END')(
        path,
      );
      rewriteDatabaseFile(path, 'sqliteXmore', 'sqlite_more');
    },
  },
]) {
  test(`a backup with ${name} is refused`, async (t) => {
    const { backup_path, folder, restore } = await backedUpServer(t);
    change(backup_path);
    await assert.rejects(restore(), /does not have the schema of this server/);
    assert.equal(existsSync(join(folder, 'restored', 'new.db')), false);
  });
}

test('a database that began at any earlier version can be backed up and restored', async (t) => {
  const { folder } = await backedUpServer(t);
  const known = { migrations: MIGRATIONS, openDatabase: openSqliteDatabase };
  for (let first = 1; first <= MIGRATIONS.length; first += 1) {
    const path = join(folder, `from-${first}.db`);
    for (let version = first; version <= MIGRATIONS.length; version += 1) {
      // Opened anew each time, as by one deploy after another.
      const database = openSqliteDatabase(path);
      migrate(database, MIGRATIONS.slice(0, version));
      database.exec('VACUUM');
      assert.ok(checkUsable(database, known).tables.length > 0);
      database.close();
    }
  }
});

test('a backup that asks for a write-ahead log is restored without one', async (t) => {
  const { folder, backup_path, restore, at_backup } = await backedUpServer(t);
  const backup = openSqliteDatabase(backup_path);
  assert.equal(backup.get('PRAGMA journal_mode = WAL')?.journal_mode, 'wal');
  backup.close();

  await restore();

  const restored_path = join(folder, 'restored', 'new.db');
  const restored = openSqliteDatabase(restored_path);
  assert.equal(restored.get('PRAGMA journal_mode')?.journal_mode, 'delete');
  restored.close();
  assert.deepEqual(everythingInFile(restored_path), withoutTokens(at_backup));
});

test('a restored file that still asks for a write-ahead log is not put in place', async (t) => {
  const { folder, backup_path, restore } = await backedUpServer(t);
  const backup = openSqliteDatabase(backup_path);
  backup.exec('PRAGMA journal_mode = WAL');
  backup.close();
  const openDatabase = (path: string) => {
    const database = openSqliteDatabase(path);
    const exec = (sql: string) => database.exec(sql.replace('PRAGMA journal_mode = DELETE;', ''));
    return { ...database, exec };
  };
  await assert.rejects(restore({ openDatabase }), /It does not use a rollback journal/);
  assert.equal(existsSync(join(folder, 'restored', 'new.db')), false);
});

test('a restore that leaves a session or a link behind is not put in place', async (t) => {
  const { folder, restore } = await backedUpServer(t);
  const openDatabase = (path: string) => {
    const database = openSqliteDatabase(path);
    const run: Database['run'] = (sql, ...values) =>
      sql.includes('sessions') ? { changed_rows: 0 } : database.run(sql, ...values);
    return { ...database, run };
  };
  await assert.rejects(restore({ openDatabase }), /There are still rows in sessions/);
  assert.equal(existsSync(join(folder, 'restored', 'new.db')), false);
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
