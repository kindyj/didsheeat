// Reads and runs the commands of docs/hosting.md that close the site for a restore and open it
// again, with stand-ins for az, curl, sleep and the script that sets up backups.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

import { findBash, forBash, run, scratchFolder } from './deploy-scratch-clone.js';

const hosting = readFileSync(join(import.meta.dirname, '..', 'docs', 'hosting.md'), 'utf8');

/** What each documented command does to an access rule. */
const rules = [...hosting.matchAll(/az webapp config access-restriction (add|remove) (.+)/g)].map(
  ([, verb, options]) => ({
    verb,
    name: /--rule-name (\S+)/.exec(options)?.[1],
    // What az assumes when it is not told.
    action: /--action (\S+)/.exec(options)?.[1] ?? 'Allow',
  }),
);
const rulesWith = (wanted) =>
  rules.filter(({ verb }) => verb === wanted).map(({ name, action }) => `${name} ${action}`);

test('every rule the docs add is removed again, by its name and its action', () => {
  assert.deepEqual(rulesWith('add'), ['closed-4 Deny', 'closed-6 Deny']);
  assert.deepEqual(rulesWith('remove'), rulesWith('add'));
});

const [opening] = [...hosting.matchAll(/```sh\r?\n(.*?)```/gs)]
  .map(([, commands]) => commands)
  .filter((commands) => commands.includes('access-restriction remove'));

/** Runs the commands that open the site, when it answers with these statuses in turn. */
async function openSite(t, ...statuses) {
  const folder = scratchFolder(t);
  mkdirSync(join(folder, 'scripts'));
  writeFileSync(join(folder, 'scripts', 'set-up-backups.sh'), 'echo SET UP');
  writeFileSync(join(folder, 'statuses'), statuses.map((status) => `${status}\n`).join(''));
  const stand_ins = `
    az() { :; }
    sleep() { :; }
    curl() {
      head -n 1 statuses
      if [ "$(wc -l <statuses)" -gt 1 ]; then tail -n +2 statuses >rest && mv rest statuses; fi
    }`;
  return run(findBash(), ['-c', `cd "$1"\n${stand_ins}\n${opening}`, 'bash', forBash(folder)], {});
}

test('backups are turned on once the site answers', async (t) => {
  const { output } = await openSite(t, 403, 503, 200);
  assert.match(output, /^THE SITE IS OPEN\nSET UP\n$/);
});

test('while the site stays closed, backups are not turned on', async (t) => {
  const { output } = await openSite(t, 403);
  assert.match(output, /^THE SITE IS STILL CLOSED: it answers 403\./);
  assert.doesNotMatch(output, /SET UP/);
});
