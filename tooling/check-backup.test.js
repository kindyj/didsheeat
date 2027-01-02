// Runs scripts/check-backup.sh with a stand-in for curl. Nothing here can reach the site.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

import { findBash, forBash, run, scratchFolder } from './deploy-scratch-clone.js';

const script = join(import.meta.dirname, '..', 'scripts', 'check-backup.sh');

// Answers only a request for the live site's health that follows no redirect and asks for the status.
const CURL = `#!/usr/bin/env bash
[[ "$1" == -q && "$*" != *-L* && "$*" != *--location* ]] || exit 2
[[ "$*" == *'\\n%{http_code}'* && "$*" == *" https://didsheeat.com/api/health" ]] || exit 2
printf '%s\\n%s' "$SITE_ANSWER" "$SITE_STATUS"
exit "$CURL_EXIT"
`;

/** Runs the check when the site gives this answer and curl ends with this exit code. */
function checkWhenAnswered(t, body, { status = 200, exit_code = 0 } = {}) {
  const folder = scratchFolder(t);
  writeFileSync(join(folder, 'curl'), CURL, { mode: 0o755 });
  const command = 'PATH="$(cd "$STAND_INS" && pwd):$PATH" exec bash "$1"';
  return run(findBash(), ['-c', command, 'bash', forBash(script)], {
    env: {
      ...process.env,
      STAND_INS: forBash(folder),
      SITE_ANSWER: body,
      SITE_STATUS: String(status),
      CURL_EXIT: String(exit_code),
    },
  });
}

const health = (is_backup_recent, more = {}) =>
  JSON.stringify({
    status: 'ok',
    checked_at: '2026-01-02T03:04:05.000Z',
    is_backup_recent,
    ...more,
  });
const reporting = { requests_origin_check_would_refuse: 12 };

test('says so when the site has a recent backup', async (t) => {
  const { status, output } = await checkWhenAnswered(t, health(true));
  assert.equal(status, 0, output);
  assert.match(output, /^BACKUP IS RECENT/);
});

test('says so while the origin check reports too', async (t) => {
  const { status, output } = await checkWhenAnswered(t, health(true, reporting));
  assert.equal(status, 0, output);
  assert.match(output, /^BACKUP IS RECENT/);
});

for (const [name, ...answer] of [
  ['the last backup is not recent', health(false)],
  ['the server says nothing of backups', health(undefined)],
  ['the last backup is not recent, and the origin check reports', health(false, reporting)],
  ['the answer says something else besides', health(true, { is_backup_recent_too: true })],
  ['the answer is not from the server', '<html>is_backup_recent</html>'],
  ['the answer is empty', ''],
  ['the site does not answer', '', { status: '000', exit_code: 7 }],
  ['the answer is cut off', health(true), { exit_code: 18 }],
  ['the answer is a redirect', health(true), { status: 301 }],
  ['the answer is an error', health(true), { status: 503 }],
  ['the answer is a page that holds the words', `<p>${health(true)}</p>`],
]) {
  test(`fails loudly when ${name}`, async (t) => {
    const { status, output } = await checkWhenAnswered(t, ...answer);
    assert.equal(status, 1, output);
    assert.match(output, /^NO RECENT BACKUP/);
    assert.doesNotMatch(output, /BACKUP IS RECENT/);
  });
}
