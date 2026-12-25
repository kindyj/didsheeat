import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';

import {
  everythingIn,
  everythingInFile,
  serverWithEntries,
  withoutTokens,
} from './testing/backups.ts';
import { runRestore } from './testing/restore-command.ts';

test('the command restores a file, says how many rows it holds, and replaces only when told', async (t) => {
  const { folder, database } = await serverWithEntries(t);
  const backup_path = join(folder, 'backup.db');
  const restored_path = join(folder, 'restored.db');
  await database.copyTo(backup_path);

  const first = runRestore(backup_path, restored_path);
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stdout, /feedings: 1/);
  assert.match(first.stdout, /RESTORED .+, and checked\./);
  assert.doesNotMatch(first.stdout, /parent@/);
  assert.deepEqual(everythingInFile(restored_path), withoutTokens(everythingIn(database)));

  const second = runRestore(backup_path, restored_path);
  assert.equal(second.status, 1);
  assert.match(second.stderr, /NOT RESTORED: There is already a file/);

  const third = runRestore(backup_path, restored_path, '--replace');
  assert.equal(third.status, 0, third.stderr);
  assert.match(third.stdout, /The database from before the restore: .+replaced-\d+/);
});

test('the command explains itself when used wrongly', () => {
  assert.match(runRestore('backup.db').stderr, /NOT RESTORED: Usage/);
  assert.match(runRestore('missing.db', 'unused.db').stderr, /NOT RESTORED: There is no file at/);
});
