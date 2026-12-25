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

const CAREGIVERS_SCRIPT = join(import.meta.dirname, 'household-caregivers.ts');

/** What follows the path of the live database in each command for caregivers in the docs. */
const DOCUMENTED_ACTIONS = [
  ...hosting.matchAll(
    /^ *node server\/src\/household-caregivers\.js \/home\/data\/didsheeat\.db (.+?)\r?$/gm,
  ),
].map(([, action = '']) => action);

/** Runs one of them on another file, with this caregiver in it. */
function runCaregivers(database_path: string, action: string, caregiver_id = '') {
  assert.ok(DOCUMENTED_ACTIONS.includes(action), `docs/hosting.md does not have: ${action}`);
  const values = action.replace('<id>', caregiver_id).split(' ');
  return spawnSync(
    process.execPath,
    ['--import', 'tsx', CAREGIVERS_SCRIPT, database_path, ...values],
    { encoding: 'utf8', timeout: 60_000 },
  );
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

test('every password and Google link is ended', async (t) => {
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
  const { folder } = await restoredAndKept(t);
  const missing = join(folder, 'mistyped.db');
  const attempts = [
    start('PASSWORDS ENDED', missing),
    start('PASSWORDS ENDED'),
    ...DOCUMENTED_ACTIONS.map((action) => runCaregivers(missing, action, 'any')),
  ];
  for (const { status, stderr } of attempts) {
    assert.equal(status, 1);
    assert.match(stderr, /There is no file at/);
    assert.equal(existsSync(missing), false);
  }
});

/** A closed site as it was before any restore, with a journal, and its backup. */
async function closedSite(t: TestContext) {
  const { folder, restored_path: backup_path, kept_path } = await restoredAndKept(t);
  const live_path = join(folder, 'closed.db');
  await copyFile(kept_path, live_path);
  // Nothing but zeros is a journal that SQLite has finished with.
  await writeFile(`${live_path}-journal`, Buffer.alloc(512));
  return { backup_path, live_path, before: everythingInFile(live_path) };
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
  const [, named] =
    /^The database from before the restore: (.+?) {2}\(.+ UTC\)$/m.exec(again.stdout) ?? [];
  return named ?? assert.fail(again.stdout);
}

test('after a second and a third restore, the file named is the one from before the first', async (t) => {
  const { backup_path, live_path, before } = await closedSite(t);
  assert.equal(runRestore(backup_path, live_path, '--replace').status, 0);
  runAgain(backup_path, live_path);
  assert.deepEqual(everythingInFile(runAgain(backup_path, live_path)), before);
  assertRestoredWithPasswordsEnded(live_path, backup_path);
});

// The database, its journal, and then the restored file.
for (const moves of [0, 1, 2, 3]) {
  test(`cut off after ${moves} moves and run again, it names the file from before the restore`, async (t) => {
    const { backup_path, live_path, before } = await closedSite(t);
    const first = runRestoreUntilMove(moves, backup_path, live_path, '--replace');
    assert.notEqual(first.status, 0);
    assert.equal(first.stdout, '');
    assert.deepEqual(everythingInFile(runAgain(backup_path, live_path)), before);
    assertRestoredWithPasswordsEnded(live_path, backup_path);
  });

  test(`so it does when a second restore is cut off after ${moves} moves`, async (t) => {
    const { backup_path, live_path, before } = await closedSite(t);
    const kept_path = runAgain(backup_path, live_path);
    await writeFile(`${live_path}-journal`, Buffer.alloc(512));
    const second = [backup_path, live_path, '--replace', '--keep', kept_path];
    assert.equal(runRestoreUntilMove(moves, ...second).stdout, '');
    const named_path = runAgain(backup_path, live_path);
    assert.equal(named_path, kept_path);
    assert.deepEqual(everythingInFile(named_path), before);
    assertRestoredWithPasswordsEnded(live_path, backup_path);
  });
}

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

for (const moves of [0, 1, undefined]) {
  const how = moves === undefined ? 'whole' : `cut off after ${moves} moves`;
  test(`without a database before, every run after one that was ${how} says so`, async (t) => {
    const { folder, restored_path: backup_path } = await restoredAndKept(t);
    const live_path = join(folder, 'closed.db');
    const first = [backup_path, live_path, '--replace'];
    if (moves === undefined)
      assert.match(runRestore(...first).stdout, /there was none .+\n.*RESTORED .+\n.+step 7/);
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

test('the caregivers of every household are listed, with the address and the day they joined', async (t) => {
  const { restored_path } = await restoredAndKept(t);
  const before = everythingInFile(restored_path);
  const { status, stdout } = runCaregivers(restored_path, 'list');
  assert.equal(status, 0);
  assert.match(
    stdout,
    /^Household gone\n {2}deleted {2}joined 1970-01-01 00:00 UTC {2}deleted@example\.com {2}owner\n {2}moved {2}joined 1970-01-01 00:00 UTC {2}moved@example\.com\n/,
  );
  assert.match(stdout, / {2}removed {2}joined .+ removed@example\.com\n/);
  assert.match(stdout, /parent@example\.com {2}owner\n/);
  assert.match(stdout, /ALL 2 HOUSEHOLDS LISTED/);
  assert.deepEqual(everythingInFile(restored_path), before);
});

const rowOf = (path: string, id: string) => {
  const database = openSqliteDatabase(path);
  const row = database.get('SELECT household_id, is_owner FROM caregivers WHERE id = ?', id);
  database.close();
  return row;
};

test('a caregiver is removed as the app does it: into a household of their own', async (t) => {
  const { restored_path } = await restoredAndKept(t);
  const before = everythingInFile(restored_path).rows;
  const { status, stdout } = runCaregivers(restored_path, 'remove <id>', 'removed');
  assert.equal(status, 0);
  assert.match(stdout, /REMOVED FROM THE HOUSEHOLD: removed/);
  const rows = everythingInFile(restored_path).rows;
  assert.equal(rows.households?.length, 3);
  assert.equal(rowOf(restored_path, 'removed')?.is_owner, 1);
  for (const table of ['babies', 'feedings', 'diapers', 'weigh_ins']) {
    assert.deepEqual(rows[table], before[table], table);
  }
});

test('an account is deleted as the app does it, and its household with the last one', async (t) => {
  const { restored_path } = await restoredAndKept(t);
  const before = everythingInFile(restored_path);
  const refused = runCaregivers(restored_path, 'delete-account <id>', 'deleted');
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /NOTHING WAS CHANGED: .+Make another caregiver its owner first/);
  assert.deepEqual(everythingInFile(restored_path), before);

  const handed_over = runCaregivers(restored_path, 'make-owner <id>', 'moved');
  assert.match(handed_over.stdout, /NOW THE OWNER: moved/);
  assert.equal(rowOf(restored_path, 'moved')?.is_owner, 1);
  for (const id of ['deleted', 'moved']) {
    assert.match(runCaregivers(restored_path, 'delete-account <id>', id).stdout, /ACCOUNT DELETED/);
    assert.equal(rowOf(restored_path, id), undefined);
  }
  const { households, babies } = everythingInFile(restored_path).rows;
  assert.equal(households?.length, 1);
  assert.deepEqual(babies, before.rows.babies);
});

test('an id that no caregiver has changes nothing', async (t) => {
  const { restored_path } = await restoredAndKept(t);
  const before = everythingInFile(restored_path);
  for (const action of DOCUMENTED_ACTIONS.filter((words) => words !== 'list')) {
    const { status, stderr } = runCaregivers(restored_path, action, 'nobody');
    assert.equal(status, 1);
    assert.match(stderr, /There is no such caregiver/);
  }
  assert.deepEqual(everythingInFile(restored_path), before);
});
