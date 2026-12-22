// Proves scripts/deploy.sh uploads nothing when a check before the upload fails.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { scratchClone } from './deploy-scratch-clone.js';

/** Runs a deploy that must stop with this message, upload nothing and leave nothing behind. */
async function assertNothingUploaded(clone, settings, message) {
  const { status, output } = await clone.deploy(settings);
  assert.equal(status, 1, output);
  assert.match(output, message);
  assert.equal(clone.uploaded(), undefined);
  assert.deepEqual(clone.leftovers(), []);
}

describe('uploads nothing when', { concurrency: true }, () => {
  // Each row: the test's name, commands run in the checkout first, and the message.
  for (const [reason, commands, message] of [
    ['the checkout is on another branch', 'git checkout -q unreviewed', /REFUSED: not on main/],
    ['no branch is checked out', 'git checkout -q --detach', /REFUSED: not on main/],
    ['a file is not committed', 'echo new >new.txt', /REFUSED: there are uncommitted changes/],
    [
      'main has a commit that GitHub does not',
      'git merge -q unreviewed',
      /REFUSED: \w+ is not the same commit as main on GitHub/,
    ],
    [
      'only a tag named main on GitHub is at the commit',
      'git merge -q unreviewed && git tag main && git push -q origin refs/tags/main',
      /REFUSED: \w+ is not the same commit as main on GitHub/,
    ],
    ['GitHub cannot be read', 'git remote set-url origin ../missing.git', /DEPLOY FAILED/],
  ]) {
    test(reason, async (t) => {
      const clone = await scratchClone(t);
      await clone.shell(commands);
      await assertNothingUploaded(clone, {}, message);
    });
  }

  // Each row: the test's name, what the stand-ins answer, and the message.
  for (const [reason, settings, message] of [
    ['az is signed out', { SIGNED_OUT: 'yes' }, /DEPLOY FAILED/],
    ['the plan is at its memory limit', { MEMORY: '85.0' }, /limit for a deploy is 85%/],
    ['the memory figure is missing', { MEMORY: '' }, /could not read the memory use/],
    ['HOST is wrong', { HOST_SETTING: '' }, /REFUSED: HOST must be/],
    ['DATA_DIR is wrong', { DATA_DIR_SETTING: 'data' }, /REFUSED: DATA_DIR must be/],
    ['DATABASE_PATH is wrong', { DATABASE_PATH_SETTING: '' }, /REFUSED: DATABASE_PATH must be/],
    ['Azure would build the zip', { BUILD_SETTING: 'true' }, /REFUSED: SCM_DO_BUILD_DURING_DEP/],
    ['the startup command cannot be read', { CONFIG_SHOW_FAILS: 'yes' }, /could not read the web/],
    ['a startup command is set', { STARTUP_COMMAND: 'npm start' }, /has a startup command/],
    ['the direct address answers', { DIRECT_BEFORE: '200' }, /REFUSED: .* did not answer 403/],
    [
      'the checks change a committed file',
      { DURING_TESTS: 'echo changed >"$EXPORTED/content.txt"' },
      /changed a committed file/,
    ],
    ['a check fails', { DURING_TESTS: 'exit 1' }, /DEPLOY FAILED/],
    [
      'the package is of another commit',
      { PACKAGED_COMMIT: '1111111111111111111111111111111111111111' },
      /the package is build 1{40}-new, not commit/,
    ],
    [
      'the checkout moves to another branch during the tests',
      { DURING_TESTS: 'git checkout -q unreviewed' },
      /REFUSED: not on main/,
    ],
    [
      'main moves here and on GitHub during the tests',
      { DURING_TESTS: 'git merge -q unreviewed && git push -q origin main' },
      /REFUSED: the checkout moved from/,
    ],
    [
      'main moves on GitHub alone during the tests',
      { DURING_TESTS: 'git push -q origin unreviewed:main' },
      /REFUSED: \w+ is not the same commit as main on GitHub/,
    ],
    [
      'the run is stopped after packaging',
      { AFTER_PACKAGING: 'kill -TERM $PPID' },
      /DEPLOY FAILED/,
    ],
    ["Azure's record cannot be read", { RECORD_UNREADABLE: 'yes' }, /DEPLOY FAILED/],
  ]) {
    test(reason, async (t) => {
      await assertNothingUploaded(await scratchClone(t), settings, message);
    });
  }
});

describe('a dry run', { concurrency: true }, () => {
  test('uploads nothing, and leaves only the zip', async (t) => {
    const { deploy, uploaded, leftovers } = await scratchClone(t);
    const { status, output } = await deploy({}, ['--dry-run']);
    assert.equal(status, 0, output);
    assert.equal(uploaded(), undefined);
    assert.deepEqual(leftovers(), ['app.zip']);
  });

  test('lists every refusal, reaches the end and exits non-zero', async (t) => {
    const { deploy, uploaded } = await scratchClone(t);
    const settings = { HOST_SETTING: '', DIRECT_BEFORE: '200' };
    const { status, output } = await deploy(settings, ['--dry-run']);
    assert.equal(status, 1, output);
    assert.match(output, /WOULD REFUSE: HOST must be/);
    assert.match(output, /WOULD REFUSE: .* did not answer 403/);
    assert.match(output, /Dry run finished/);
    assert.match(output, /would have been refused for 2 reason/);
    assert.equal(uploaded(), undefined);
  });

  test('is not taken from a mistyped option', async (t) => {
    const { deploy, uploaded } = await scratchClone(t);
    const { status, output } = await deploy({}, ['--dryrun']);
    assert.equal(status, 2, output);
    assert.equal(uploaded(), undefined);
  });
});
