// Runs the commands that docs/hosting.md gives for the accounts after a restore.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';

import { isPasswordCorrect } from './auth/passwords.ts';
import { openSqliteDatabase } from './ports/sqlite-database.ts';
import { everythingInFile, serverWithEntries } from './testing/backups.ts';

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
  return { restored_path, kept_path };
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
