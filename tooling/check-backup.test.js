// Runs scripts/check-backup.sh with a stand-in for curl. Nothing here can reach the site.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

import { findBash, forBash, run, scratchFolder } from './deploy-scratch-clone.js';

const script = join(import.meta.dirname, '..', 'scripts', 'check-backup.sh');

// Answers only a request for the live site's health that fails on an error answer.
const CURL = `#!/usr/bin/env bash
[[ " $* " == *" --fail "* && " $* " == *" https://didsheeat.com/api/health "* ]] || exit 2
printf '%s' "$SITE_ANSWER"
exit "$CURL_EXIT"
`;

/** Runs the check when curl prints this and ends with this exit code. */
function checkWhenAnswered(t, body, exit_code = 0) {
  const folder = scratchFolder(t);
  writeFileSync(join(folder, 'curl'), CURL, { mode: 0o755 });
  const command = 'PATH="$(cd "$STAND_INS" && pwd):$PATH" exec bash "$1"';
  return run(findBash(), ['-c', command, 'bash', forBash(script)], {
    env: {
      ...process.env,
      STAND_INS: forBash(folder),
      SITE_ANSWER: body,
      CURL_EXIT: String(exit_code),
    },
  });
}

const health = (is_backup_recent) =>
  JSON.stringify({ status: 'ok', checked_at: '2026-01-02T03:04:05.000Z', is_backup_recent });

test('says so when the site has a recent backup', async (t) => {
  const { status, output } = await checkWhenAnswered(t, health(true));
  assert.equal(status, 0, output);
  assert.match(output, /^BACKUP IS RECENT/);
});

for (const [name, ...answer] of [
  ['the last backup is not recent', health(false)],
  ['the server says nothing of backups', health(undefined)],
  ['the answer is not from the server', '<html>is_backup_recent</html>'],
  ['the answer is empty', ''],
  ['the site answers with an error or not at all', '', 22],
  ['the answer is cut off', health(true), 18],
]) {
  test(`fails loudly when ${name}`, async (t) => {
    const { status, output } = await checkWhenAnswered(t, ...answer);
    assert.equal(status, 1, output);
    assert.match(output, /^NO RECENT BACKUP/);
    assert.doesNotMatch(output, /BACKUP IS RECENT/);
  });
}
