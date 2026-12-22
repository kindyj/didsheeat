// Proves scripts/deploy.sh uploads the checked commit, and reports success only when
// the new build is live and healthy.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { scratchClone } from './deploy-scratch-clone.js';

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

  test('packages the checked commit whatever the checkout holds by then', async (t) => {
    const { commit, deploy, uploaded } = await scratchClone(t);
    const { status, output } = await deploy({
      DURING_TESTS: 'git checkout -q unreviewed',
      AFTER_PACKAGING: 'git checkout -q main',
    });
    assert.equal(status, 0, output);
    assert.equal(uploaded(), `${commit}-new reviewed`);
  });

  test('is not confused by a tag named main', async (t) => {
    const { commit, shell, deploy, uploaded } = await scratchClone(t);
    await shell('git tag main unreviewed && git push -q origin refs/tags/main');
    const { status, output } = await deploy();
    assert.equal(status, 0, output);
    assert.equal(uploaded(), `${commit}-new reviewed`);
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
