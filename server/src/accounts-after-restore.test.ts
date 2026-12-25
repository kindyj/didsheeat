// Runs the commands that docs/hosting.md gives for the accounts after a restore.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { copyFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';

import { isPasswordCorrect } from './auth/passwords.ts';
import { migrate } from './migrations.ts';
import { openSqliteDatabase } from './ports/sqlite-database.ts';
import { everythingInFile, serverWithEntries } from './testing/backups.ts';
import { runRestore, runRestoreUntilMove } from './testing/restore-command.ts';

const hosting = readFileSync(join(import.meta.dirname, '..', '..', 'docs', 'hosting.md'), 'utf8');

/** The script in the docs that ends by printing this. */
function documentedScript(last_line: string): string {
  const scripts = [...hosting.matchAll(/<<'JS'\r?\n(.*?)\n\s*JS\r?\n/gs)].map(([, body]) => body);
  const script = scripts.find((body) => body?.includes(last_line));
  return script ?? assert.fail(`docs/hosting.md has no script that prints ${last_line}`);
}

const start = (last_line: string, ...paths: string[]) =>
  spawnSync(process.execPath, ['-', ...paths], {
    input: documentedScript(last_line),
    encoding: 'utf8',
    timeout: 60_000,
  });

function runScript(last_line: string, ...paths: string[]) {
  const { stdout, stderr, status } = start(last_line, ...paths);
  assert.equal(status, 0, stderr);
  assert.match(stdout, new RegExp(last_line));
}

/** A restored database, and the one it replaced, in which the accounts have changed since. */
async function restoredAndKept(t: TestContext) {
  const { folder, database } = await serverWithEntries(t);
  database.exec(`
    INSERT INTO households VALUES ('gone', 'us', 1);
    INSERT INTO caregivers SELECT 'removed', household_id, 'removed@example.com', 'old', 2, 0
      FROM caregivers;
    INSERT INTO caregivers VALUES ('deleted', 'gone', 'deleted@example.com', 'old', 2, 1);
    INSERT INTO caregivers VALUES ('moved', 'gone', 'moved@example.com', 'old', 3, 0);
    INSERT INTO google_identities VALUES ('google-1', 'removed');
  `);
  const restored_path = join(folder, 'restored.db');
  await database.copyTo(restored_path);
  database.exec(`
    UPDATE households SET display_units =
      CASE display_units WHEN 'us' THEN 'metric' ELSE 'us' END;
    INSERT INTO households VALUES ('fresh', 'metric', 5);
    UPDATE caregivers SET household_id = 'fresh', is_owner = 1, joined_at_ms = 5,
      password_hash = 'new' WHERE id = 'removed';
    DELETE FROM caregivers WHERE id = 'deleted';
    UPDATE caregivers SET household_id = 'fresh', joined_at_ms = 6 WHERE id = 'moved';
    DELETE FROM households WHERE id = 'gone';
    INSERT INTO caregivers VALUES ('joined', 'fresh', 'joined@example.com', 'new', 7, 0);
    DELETE FROM google_identities;
    INSERT INTO google_identities VALUES ('google-2', 'joined');
    DELETE FROM feedings;
  `);
  const kept_path = join(folder, 'live.db.replaced-1');
  await database.copyTo(kept_path);
  return { folder, database, restored_path, kept_path };
}

test('the accounts are as they were before the restore, and the entries as in the backup', async (t) => {
  const { restored_path, kept_path } = await restoredAndKept(t);
  const restored = everythingInFile(restored_path).rows;
  const kept = everythingInFile(kept_path).rows;

  runScript('ACCOUNTS PUT RIGHT', restored_path, kept_path);

  const { households, caregivers, google_identities, ...others } =
    everythingInFile(restored_path).rows;
  assert.deepEqual(households, kept.households);
  assert.deepEqual(caregivers, kept.caregivers);
  assert.deepEqual(google_identities, kept.google_identities);
  assert.equal(others.feedings?.length, 1);
  for (const [name, rows] of Object.entries(others)) assert.deepEqual(rows, restored[name], name);
});

test('given the files the wrong way round, or only one, it changes nothing', async (t) => {
  const { restored_path, kept_path } = await restoredAndKept(t);
  const before = [restored_path, kept_path].map(everythingInFile);
  for (const paths of [
    [kept_path, restored_path],
    [restored_path, restored_path],
    [kept_path, kept_path],
    [restored_path],
  ]) {
    const { status, stdout, stderr } = start('ACCOUNTS PUT RIGHT', ...paths);
    assert.equal(status, 1);
    assert.equal(stdout, '');
    assert.match(stderr, /Give the live file first/);
  }
  assert.deepEqual([restored_path, kept_path].map(everythingInFile), before);
});

test('the old file is attached so that it cannot be written to', () => {
  assert.match(documentedScript('ACCOUNTS PUT RIGHT'), /ATTACH \? AS kept'\)\.run\(.+\?mode=ro`\)/);
});

test('without the old file, every password and Google link is ended', async (t) => {
  const { restored_path } = await restoredAndKept(t);
  runScript('PASSWORDS ENDED', restored_path);

  assert.deepEqual(everythingInFile(restored_path).rows.google_identities, []);
  const database = openSqliteDatabase(restored_path);
  const hashes = database
    .all('SELECT password_hash FROM caregivers')
    .map(({ password_hash }) => String(password_hash));
  database.close();
  assert.equal(new Set(hashes).size, 4);
  for (const hash of hashes) assert.equal(await isPasswordCorrect('old', hash), false);
});

test('a live path with nothing there is refused, and no file is made', async (t) => {
  const { folder, kept_path } = await restoredAndKept(t);
  const missing = join(folder, 'mistyped.db');
  for (const [last_line, ...paths] of [
    ['ACCOUNTS PUT RIGHT', missing, kept_path],
    ['PASSWORDS ENDED', missing],
    ['PASSWORDS ENDED'],
  ] as const) {
    const { status, stderr } = start(last_line, ...paths);
    assert.equal(status, 1);
    assert.match(stderr, /There is no file at/);
    assert.equal(existsSync(missing), false);
  }
});

test('an old file with an unfinished journal is refused until SQLite has opened it once', async (t) => {
  const { database, folder, restored_path, kept_path } = await restoredAndKept(t);
  const kept = everythingInFile(kept_path).rows;
  const live_path = join(folder, 'writing.db');
  await database.copyTo(live_path);
  const live = openSqliteDatabase(live_path);
  // With so small a cache, a change is written to the file before it is committed.
  live.exec(`
    PRAGMA cache_size = 1; BEGIN; UPDATE caregivers SET password_hash = 'unfinished';
    CREATE TABLE more (text TEXT);
    WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 500)
      INSERT INTO more SELECT hex(randomblob(500)) FROM n;
  `);
  for (const ending of ['', '-journal']) await copyFile(live_path + ending, kept_path + ending);
  live.exec('ROLLBACK');
  live.close();

  const refused = start('ACCOUNTS PUT RIGHT', restored_path, kept_path);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /attempt to write a readonly database/);

  runScript('JOURNAL FINISHED', kept_path);
  runScript('ACCOUNTS PUT RIGHT', restored_path, kept_path);
  assert.deepEqual(everythingInFile(restored_path).rows.caregivers, kept.caregivers);
});

/** A closed site as it was before any restore, with a journal, and its backup. */
async function closedSite(t: TestContext) {
  const { folder, restored_path: backup_path, kept_path } = await restoredAndKept(t);
  const live_path = join(folder, 'closed.db');
  await copyFile(kept_path, live_path);
  // Nothing but zeros is a journal that SQLite has finished with.
  await writeFile(`${live_path}-journal`, Buffer.alloc(512));
  const { households, caregivers, google_identities } = everythingInFile(live_path).rows;
  return { backup_path, live_path, accounts: { households, caregivers, google_identities } };
}

/** Does what the docs say after a run that may have been cut off, and returns what it names. */
function runAgain(backup_path: string, live_path: string): string {
  const replace = [backup_path, live_path, '--replace'];
  let again = runRestore(...replace);
  if (again.stderr.includes('Another restore began')) {
    const [, lock_path = ''] = /^ {2}(.+\.restore-lock)$/m.exec(again.stderr) ?? [];
    rmSync(lock_path);
    again = runRestore(...replace);
  }
  if (again.status !== 0) {
    const [, oldest = ''] = /^ {2}(.+\.replaced-\d+) {2}\(/m.exec(again.stderr) ?? [];
    assert.ok(existsSync(oldest), again.stderr);
    again = runRestore(...replace, '--keep', oldest);
  }
  assert.equal(again.status, 0, again.stderr);
  const [, named] = /^The database from before the restore: (.+)$/m.exec(again.stdout) ?? [];
  return named ?? assert.fail(again.stdout);
}

function assertAccountsPutRight(live_path: string, kept_path: string, accounts: object) {
  runScript('ACCOUNTS PUT RIGHT', live_path, kept_path);
  const { households, caregivers, google_identities } = everythingInFile(live_path).rows;
  assert.deepEqual({ households, caregivers, google_identities }, accounts);
}

test('after a second and a third restore, the accounts are those from before the first', async (t) => {
  const { backup_path, live_path, accounts } = await closedSite(t);
  assert.equal(runRestore(backup_path, live_path, '--replace').status, 0);
  runAgain(backup_path, live_path);
  assertAccountsPutRight(live_path, runAgain(backup_path, live_path), accounts);
});

// The database, its journal, and then the restored file.
for (const moves of [0, 1, 2, 3]) {
  test(`cut off after ${moves} moves and run again, it names the file from before the restore`, async (t) => {
    const { backup_path, live_path, accounts } = await closedSite(t);
    const first = runRestoreUntilMove(moves, backup_path, live_path, '--replace');
    assert.notEqual(first.status, 0);
    assert.equal(first.stdout, '');
    assertAccountsPutRight(live_path, runAgain(backup_path, live_path), accounts);
  });

  test(`so it does when a second restore is cut off after ${moves} moves`, async (t) => {
    const { backup_path, live_path, accounts } = await closedSite(t);
    const kept_path = runAgain(backup_path, live_path);
    await writeFile(`${live_path}-journal`, Buffer.alloc(512));
    const second = [backup_path, live_path, '--replace', '--keep', kept_path];
    assert.equal(runRestoreUntilMove(moves, ...second).stdout, '');
    const named_path = runAgain(backup_path, live_path);
    assert.equal(named_path, kept_path);
    assertAccountsPutRight(live_path, named_path, accounts);
  });
}

const USE_OTHER_COMMANDS = /USE THE "PASSWORDS ENDED" COMMANDS in step 7/;

function makeEmptyDatabase(path: string) {
  const database = openSqliteDatabase(path);
  migrate(database);
  database.close();
}

/** Ends the passwords as the docs say, and checks that everything else of the backup is there. */
function assertRestoredWithPasswordsEnded(live_path: string, backup_path: string) {
  runScript('PASSWORDS ENDED', live_path);
  const live = everythingInFile(live_path).rows;
  const backup = everythingInFile(backup_path).rows;
  for (const table of ['caregivers', 'households', 'babies', 'feedings']) {
    assert.ok(backup[table]?.length, table);
    assert.equal(live[table]?.length, backup[table].length, table);
  }
}

test('when an empty database was replaced, it says which commands to use, and the others refuse', async (t) => {
  const { folder, restored_path: backup_path } = await restoredAndKept(t);
  const live_path = join(folder, 'closed.db');
  makeEmptyDatabase(live_path);
  const { status, stdout } = runRestore(backup_path, live_path, '--replace');
  assert.equal(status, 0);
  assert.match(stdout, USE_OTHER_COMMANDS);
  const kept_path = runAgain(backup_path, live_path);

  const before = everythingInFile(live_path);
  const refused = start('ACCOUNTS PUT RIGHT', live_path, kept_path);
  assert.equal(refused.status, 1);
  assert.equal(refused.stdout, '');
  assert.match(refused.stderr, /The old file has no caregivers/);
  assert.deepEqual(everythingInFile(live_path), before);
  assertRestoredWithPasswordsEnded(live_path, backup_path);
});

test('the other commands are not named when the old file has caregivers', async (t) => {
  const { backup_path, live_path } = await closedSite(t);
  assert.doesNotMatch(runRestore(backup_path, live_path, '--replace').stdout, USE_OTHER_COMMANDS);
});

for (const moves of [0, 1, undefined]) {
  const how = moves === undefined ? 'whole' : `cut off after ${moves} moves`;
  test(`without a database before, every run after one that was ${how} says so`, async (t) => {
    const { folder, restored_path: backup_path } = await restoredAndKept(t);
    const live_path = join(folder, 'closed.db');
    const first = [backup_path, live_path, '--replace'];
    if (moves === undefined) assert.match(runRestore(...first).stdout, USE_OTHER_COMMANDS);
    else assert.equal(runRestoreUntilMove(moves, ...first).stdout, '');
    // As a server does that is started without its database.
    if (!existsSync(live_path)) makeEmptyDatabase(live_path);

    for (const run of [2, 3]) {
      assert.equal(runAgain(backup_path, live_path), 'there was none', `run ${run}`);
    }
    assert.deepEqual(
      readdirSync(folder).filter((name) => name.startsWith('closed.db.replaced-')),
      [],
    );
    assertRestoredWithPasswordsEnded(live_path, backup_path);
  });
}
