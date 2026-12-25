// Runs scripts/set-up-backups.sh with a stand-in for az. Nothing here can reach Azure.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

import { findBash, forBash, run, scratchFolder } from './deploy-scratch-clone.js';

const script = join(import.meta.dirname, '..', 'scripts', 'set-up-backups.sh');
const PRINCIPAL = '11111111-2222-3333-4444-555555555555';
const ADDRESS = 'https://didsheeatexample.blob.core.windows.net/database';

const AZ = `#!/usr/bin/env bash
echo "$*" >>"$STAND_INS/az-calls"
if [ -n "\${FAILS_AT:-}" ] && [[ "$*" == *"$FAILS_AT"* ]]; then exit 1; fi
case "$*" in
  "account show"*) printf 'subscription-1\\r\\n' ;;
  *defaultHostName*) printf '%s\\r\\n' "\${HOST_NAME-didsheeat.azurewebsites.net}" ;;
  *identity.principalId*) printf '%s\\r\\n' "\${IDENTITY-}" ;;
  "webapp identity assign"*) printf '%s\\r\\n' "\${ASSIGNED-${PRINCIPAL}}" ;;
  "deployment group what-if"*) echo "Resource changes: 6 to create." ;;
  "deployment group create"*) printf '%s\\r\\n' "\${ADDRESS-${ADDRESS}}" ;;
  "storage account list"*) printf '%s\\r\\n' "\${OWNED-didsheeatexample}" ;;
  "webapp config appsettings set"*) echo a-value-of-a-setting ;;
  *) echo "unexpected: az $*" >&2; exit 1 ;;
esac
`;

/** Runs the script, and gives what it printed and the changes it asked Azure for, in order. */
async function setUp(t, { args = [], ...answers } = {}) {
  const folder = scratchFolder(t);
  writeFileSync(join(folder, 'az'), AZ, { mode: 0o755 });
  const command = 'PATH="$(cd "$STAND_INS" && pwd):$PATH" exec bash "$@"';
  const { status, output } = await run(
    findBash(),
    ['-c', command, 'bash', forBash(script), ...args],
    { env: { ...process.env, STAND_INS: forBash(folder), ...answers } },
  );
  const calls_path = join(folder, 'az-calls');
  const calls = existsSync(calls_path) ? readFileSync(calls_path, 'utf8').trim().split('\n') : [];
  const changes = calls.filter((call) => /\b(assign|create|set)\b/.test(call));
  return { status, output, calls, changes };
}

test('makes the identity, then the storage, and points the server at it last', async (t) => {
  const { status, output, calls, changes } = await setUp(t);
  assert.equal(status, 0, output);
  assert.match(output, /^SET UP: /m);
  assert.doesNotMatch(output, /a-value-of-a-setting/);

  assert.equal(changes.length, 3);
  assert.match(changes[0], /^webapp identity assign -g didsheeat -n didsheeat /);
  assert.match(changes[1], /^deployment group create -g didsheeat /);
  assert.ok(changes[1].includes(`webAppPrincipalId=${PRINCIPAL} `));
  assert.ok(changes[2].includes(`--settings BACKUP_CONTAINER_URL=${ADDRESS} `));
  assert.equal(calls.at(-1), changes[2]);
  assert.match(calls.at(-2), /^storage account list -g didsheeat /);
  for (const call of calls.slice(1)) assert.match(call, /--subscription subscription-1 /);
});

for (const IDENTITY of ['', PRINCIPAL]) {
  test(`a dry run changes nothing, ${IDENTITY ? 'with' : 'without'} an identity`, async (t) => {
    const { status, output, calls, changes } = await setUp(t, { args: ['--dry-run'], IDENTITY });
    assert.equal(status, 0, output);
    assert.match(output, /6 to create[^]*DRY RUN: nothing was changed/);
    assert.match(calls.at(-1), /^deployment group what-if /);
    assert.deepEqual(changes, []);
  });
}

for (const [name, answers, changes_made] of [
  ['nobody is signed in', { FAILS_AT: 'account show' }, 0],
  ['the web app is not there', { HOST_NAME: '' }, 0],
  ['the identity fails', { FAILS_AT: 'identity assign' }, 1],
  ['the identity cannot be read', { ASSIGNED: '' }, 1],
  ['the storage fails', { FAILS_AT: 'group create' }, 2],
  ['the address is not one of Blob Storage', { ADDRESS: 'https://example.com/database' }, 2],
  ['the account is not in the resource group', { OWNED: '' }, 2],
  ['the accounts cannot be read', { FAILS_AT: 'storage account list' }, 2],
]) {
  test(`stops before the server is told anything when ${name}`, async (t) => {
    const { status, output, changes } = await setUp(t, answers);
    assert.equal(status, 1, output);
    assert.match(output, /^NOT SET UP: /m);
    assert.equal(changes.length, changes_made);
    assert.doesNotMatch(changes.join('\n'), /appsettings/);
  });
}

test('says so when the setting cannot be set', async (t) => {
  const { status, output } = await setUp(t, { FAILS_AT: 'appsettings set' });
  assert.equal(status, 1);
  assert.match(output, /^NOT SET UP: /m);
  assert.doesNotMatch(output, /^SET UP/m);
});

test('refuses an option it does not know', async (t) => {
  const { status, calls } = await setUp(t, { args: ['--dryrun'] });
  assert.equal(status, 2);
  assert.deepEqual(calls, []);
});
