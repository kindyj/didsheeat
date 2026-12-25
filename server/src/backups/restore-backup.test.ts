import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, truncate, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';

import { migrate, MIGRATIONS } from '../migrations.ts';
import type { Database } from '../ports/index.ts';
import { openSqliteDatabase } from '../ports/sqlite-database.ts';
import {
  addTokens,
  everythingIn,
  everythingInFile,
  rewriteSchema,
  serverWithEntries,
  TOKEN_TABLES,
  withoutTokens,
} from '../testing/backups.ts';
import { checkUsable, countRows, quoted } from './check-database.ts';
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

for (const { name, change } of [
  { name: 'an extra column', change: 'ALTER TABLE babies ADD COLUMN more TEXT' },
  { name: 'an extra index', change: 'CREATE INDEX more ON babies (household_id)' },
  { name: 'a missing index', change: 'DROP INDEX feedings_by_baby' },
  {
    name: 'an altered table',
    change: rewriteSchema("sql = replace(sql, 'ON DELETE SET NULL', 'ON DELETE CASCADE')"),
  },
  {
    name: 'a trigger under a name of SQLite',
    change: `CREATE TRIGGER more AFTER DELETE ON sessions BEGIN DELETE FROM babies; END;
      ${rewriteSchema("name = 'sqlite_more', sql = replace(sql, 'more', 'sqlite_more') WHERE name = 'more'")}`,
  },
]) {
  test(`a backup with ${name} is refused`, async (t) => {
    const { backup_path, folder, restore } = await backedUpServer(t);
    const backup = openSqliteDatabase(backup_path);
    backup.exec(change);
    backup.close();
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

test('when the old files cannot all be moved, they are put back', async (t) => {
  const { folder, clock, restore } = await backedUpServer(t);
  const database_path = join(folder, 'closed.db');
  await writeFile(database_path, 'the old one');
  await writeFile(`${database_path}-journal`, 'its journal');
  const stamp = clock.now().toISOString().replace(/\D/g, '');
  await mkdir(`${database_path}.replaced-${stamp}-journal`);

  await assert.rejects(restore({ database_path, may_replace: true }), /could not be replaced/);

  assert.equal(await readFile(database_path, 'utf8'), 'the old one');
  assert.equal(await readFile(`${database_path}-journal`, 'utf8'), 'its journal');
  assert.equal(existsSync(`${database_path}.replaced-${stamp}`), false);
});

test('a run after one that was cut off keeps the old file and its journal together', async (t) => {
  const { folder, restore } = await backedUpServer(t);
  const database_path = join(folder, 'closed.db');
  await writeFile(`${database_path}.replaced-20260101000000000`, 'the old one');
  await writeFile(`${database_path}.restoring-20260101000000000`, 'the new one');
  await writeFile(`${database_path}-journal`, 'its journal');

  const { kept_path } = await restore({ database_path, may_replace: true });

  assert.equal(kept_path, `${database_path}.replaced-20260101000000000`);
  assert.equal(await readFile(`${kept_path}`, 'utf8'), 'the old one');
  assert.equal(await readFile(`${kept_path}-journal`, 'utf8'), 'its journal');
  assert.equal(existsSync(`${database_path}.restoring-20260101000000000`), false);
});

test('while files of earlier restores are kept, it names them all and asks which to go on with', async (t) => {
  const { folder, clock, restore } = await backedUpServer(t);
  const database_path = join(folder, 'closed.db');
  const older = `${database_path}.replaced-20250101000000000`;
  const newer = `${database_path}.replaced-20260101123456789`;
  const files = { [database_path]: 'restored', [older]: 'older', [newer]: 'newer' };
  for (const [path, text] of Object.entries(files)) await writeFile(path, text);

  for (const keep_path of [undefined, join(folder, 'another.db')]) {
    await assert.rejects(
      restore({ database_path, may_replace: true, keep_path }),
      ({ message }) => {
        assert.ok(message.indexOf(older) < message.indexOf(newer));
        assert.match(
          message,
          /replaced-20260101123456789 {2}\(replaced at 2026-01-01 12:34:56 UTC\)/,
        );
        assert.match(message, /--replace --keep/);
        return true;
      },
    );
  }
  for (const [path, text] of Object.entries(files))
    assert.equal(await readFile(path, 'utf8'), text);

  const { kept_path } = await restore({ database_path, may_replace: true, keep_path: newer });
  assert.equal(kept_path, newer);
  assert.equal(await readFile(older, 'utf8'), 'older');
  assert.equal(await readFile(newer, 'utf8'), 'newer');
  const stamp = clock.now().toISOString().replace(/\D/g, '');
  assert.equal(await readFile(`${database_path}.set-aside-${stamp}`, 'utf8'), 'restored');
});

test('a journal left without its database goes to the file that was moved last', async (t) => {
  const { folder, restore } = await backedUpServer(t);
  for (const last of ['replaced', 'set-aside']) {
    const database_path = join(folder, `${last}.db`);
    const keep_path = `${database_path}.replaced-20260101000000000`;
    await writeFile(keep_path, 'the old one');
    const last_path = `${database_path}.${last}-2026010${last === 'replaced' ? 1 : 2}000000000`;
    await writeFile(last_path, 'the last one');
    await writeFile(`${database_path}-journal`, 'its journal');
    const { kept_path } = await restore({ database_path, may_replace: true, keep_path });
    assert.equal(kept_path, keep_path);
    assert.equal(await readFile(`${last_path}-journal`, 'utf8'), 'its journal');
  }
});

test('a journal without its database is moved aside, and not called the old file', async (t) => {
  const { folder, restore } = await backedUpServer(t);
  const database_path = join(folder, 'closed.db');
  await writeFile(`${database_path}-journal`, 'a journal');
  const { kept_path } = await restore({ database_path, may_replace: true });
  assert.equal(kept_path, undefined);
  assert.equal(existsSync(`${database_path}-journal`), false);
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
