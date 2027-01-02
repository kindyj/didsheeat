// Proves scripts/deploy.sh uploads the checked commit, and reports success only when
// the new build is live and healthy.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';

import { scratchClone } from './deploy-scratch-clone.js';

const GITHUB_MAIN = 'https://github.com/kindyj/didsheeat.git refs/heads/main';

/** The start script of the package.json that scripts/deploy-package.sh puts in the zip. */
function zipStartScript() {
  const path = join(import.meta.dirname, '..', 'scripts', 'deploy-package.sh');
  const [, json] = /"\$app\/package\.json" <<'JSON'\r?\n(.*)\r?\n/.exec(readFileSync(path, 'utf8'));
  return JSON.parse(json).scripts.start;
}

describe('a deploy that succeeds', { concurrency: true }, () => {
  test('waits for the new build when that commit was already live', async (t) => {
    const { commit, deploy, uploaded, pageReads, leftovers } = await scratchClone(t);
    const { status, output } = await deploy();
    assert.equal(status, 0, output);
    assert.match(output, /== Deployed/);
    assert.equal(uploaded(), `${commit}-new reviewed`);
    assert.equal(pageReads(), 3);
    assert.deepEqual(leftovers(), []);
  });

  // Each row: the test's name, and the web app's startup command as az prints it.
  for (const [command, printed] of [
    ['no startup command', ''],
    ['the startup command that runs node', 'node server/src/index.js'],
    ['that command on a line az ends as on Windows', 'node server/src/index.js\r'],
    ["the command of the zip's own start script", zipStartScript()],
  ]) {
    test(`goes on with ${command}`, async (t) => {
      const { commit, deploy, uploaded } = await scratchClone(t);
      const { status, output } = await deploy({ STARTUP_COMMAND: printed });
      assert.equal(status, 0, output);
      assert.equal(uploaded(), `${commit}-new reviewed`);
    });
  }

  // Each row: the test's name, and commands run in the checkout first.
  for (const [state, commands] of [
    ['is on another branch', 'git checkout -q unreviewed'],
    ['has a main that is ahead', 'git merge -q unreviewed'],
    ['has files that are not committed', 'printf unreviewed >content.txt; echo new >new.txt'],
    [
      'has an origin that is another repository',
      'git init -q --bare ../other.git && git push -q ../other.git unreviewed:main && git remote set-url origin ../other.git && git pull -q origin main',
    ],
    ['has no origin', 'git remote remove origin'],
  ]) {
    test(`uploads main from GitHub when the checkout ${state}`, async (t) => {
      const { commit, shell, deploy, uploaded } = await scratchClone(t);
      await shell(commands);
      const { status, output } = await deploy();
      assert.equal(status, 0, output);
      assert.equal(uploaded(), `${commit}-new reviewed`);
    });
  }

  test('uploads the branch main when GitHub also has a tag named main', async (t) => {
    const { commit, shell, deploy, uploaded } = await scratchClone(t);
    await shell('git tag main unreviewed && git push -q origin refs/tags/main');
    const { status, output } = await deploy();
    assert.equal(status, 0, output);
    assert.equal(uploaded(), `${commit}-new reviewed`);
  });

  test("gives git none of the shell's settings", async (t) => {
    const { commit, shell, deploy, uploaded, noted } = await scratchClone(t);
    await shell('git checkout -q unreviewed');
    const { status, output } = await deploy({
      GIT_DIR: '.git',
      GIT_WORK_TREE: '.',
      GIT_CONFIG_COUNT: '1',
      GIT_CONFIG_KEY_0: 'core.bare',
      GIT_CONFIG_VALUE_0: 'false',
    });
    assert.equal(status, 0, output);
    assert.equal(uploaded(), `${commit}-new reviewed`);
    const given = new Set(noted('git-environment').map((line) => line.replace(/=.*/, '')));
    assert.deepEqual([...given].sort(), [
      'GIT_CONFIG_GLOBAL',
      'GIT_CONFIG_NOSYSTEM',
      'GIT_NO_REPLACE_OBJECTS',
      'GIT_TERMINAL_PROMPT',
    ]);
    assert.ok(noted('git-environment').includes('GIT_NO_REPLACE_OBJECTS=1'));
    assert.ok(noted('git-environment').includes('GIT_CONFIG_NOSYSTEM=1'));
    const global = noted('git-environment').filter((line) => line.startsWith('GIT_CONFIG_GLOBAL='));
    assert.ok(
      global.every((line) => /\/tmp\.[^/]+\/empty$/.test(line)),
      global.join('\n'),
    );
  });

  test('runs every check on the files it uploads, and builds without a developer address', async (t) => {
    const { deploy, noted } = await scratchClone(t);
    const { status, output } = await deploy({ EXPO_PUBLIC_API_URL: 'http://dev.example' });
    assert.equal(status, 0, output);
    assert.deepEqual(noted('npm-calls'), [
      'ci --no-audit --no-fund with a developer address',
      'test with a developer address',
      'run typecheck with a developer address',
      'run lint with a developer address',
      'run build:web --workspace client -- --clear',
    ]);
  });

  test('names the subscription in every az call, and empties the old files', async (t) => {
    const { deploy, noted } = await scratchClone(t);
    const { status, output } = await deploy();
    assert.equal(status, 0, output);
    const [first, ...rest] = noted('az-calls');
    assert.match(first, /^account show /);
    for (const call of rest) assert.match(call, / --subscription subscription-1 /, call);
    const uploads = rest.filter((call) => call.startsWith('webapp deploy '));
    assert.equal(uploads.length, 1);
    assert.match(uploads[0], / -g didsheeat -n didsheeat /);
    assert.match(uploads[0], / --type zip --clean true /);
  });

  test('reads main from GitHub by its full name, before the checks and again after', async (t) => {
    const { deploy, noted } = await scratchClone(t);
    const { status, output } = await deploy();
    assert.equal(status, 0, output);
    const fetches = noted('git-calls').filter((call) => / fetch /.test(call));
    assert.equal(fetches.length, 2);
    for (const call of fetches) assert.ok(call.endsWith(GITHUB_MAIN), call);
  });
});

describe('reports failure when', { concurrency: true }, () => {
  // One second is long enough for a wait that must run out.
  const NO_RECORD = { DEPLOY_RECORD_WAIT_SECS: '1' };

  for (const [reason, settings, message] of [
    ['the upload fails', { UPLOAD_FAILS: 'yes' }, /DEPLOY FAILED/],
    [
      'Azure reports failure',
      { NEWEST_DEPLOYMENT: 'after 3', ...NO_RECORD },
      /Azure reports the deployment failed/,
    ],
    [
      'Azure never finishes',
      { NEWEST_DEPLOYMENT: 'after 1', ...NO_RECORD },
      /Azure did not report success within 1 seconds/,
    ],
    [
      'the only success is the previous deployment',
      { NEWEST_DEPLOYMENT: 'before 4', ...NO_RECORD },
      /Azure did not report success within 1 seconds/,
    ],
    [
      'the new build never appears',
      { PAGE_STAYS_OLD: 'yes', DEPLOY_SITE_WAIT_SECS: '1' },
      /is not running build \w+-new after 1 seconds/,
    ],
    ['the health check does not answer', { HEALTH_UNREACHABLE: 'yes' }, /health did not answer/],
    [
      'the health check answers something else',
      { HEALTH_REPLY: '{"status":"down"}' },
      /health answered: {"status":"down"}/,
    ],
    ['the direct address starts answering', { DIRECT_AFTER: '200' }, /must answer 403/],
  ]) {
    test(reason, async (t) => {
      const { deploy, leftovers } = await scratchClone(t);
      const { status, output } = await deploy(settings);
      assert.equal(status, 1, output);
      assert.match(output, message);
      assert.doesNotMatch(output, /== Deployed/);
      assert.deepEqual(leftovers(), []);
    });
  }
});
