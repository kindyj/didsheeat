import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { test } from 'node:test';

import { smallBrowser } from './small-browser.ts';

/** A build's worker, and the site as the server sends it. */
function aBuild(name: string) {
  const script = `/_expo/entry-${name}.js`;
  const screen = `/_expo/day-${name}.js`;
  return {
    shell: { build: name, files: ['/', script, screen, '/icon.png'], page_scripts: [script] },
    site: { '/': `page of ${script}`, [script]: name, [screen]: name, '/icon.png': name },
  };
}

type Browser = ReturnType<typeof smallBrowser>;

async function installBuild({ network, startWorker }: Browser, name: string) {
  const { shell, site } = aBuild(name);
  network.site = { ...site, '/api/babies': 'a family', '/API/babies': 'a family' };
  const worker = startWorker(shell);
  await worker.install();
  await worker.activate();
  network.sent.length = 0;
  return worker;
}

const words = async (answer: Promise<Response> | undefined) => (await answer)?.text();

test('nothing but the files of the build is ever stored', async () => {
  const browser = smallBrowser();
  const worker = await installBuild(browser, 'one');
  const stored = {
    'app-shell-one': ['/', '/_expo/day-one.js', '/_expo/entry-one.js', '/icon.png'],
  };
  assert.deepEqual(browser.storedPaths(), stored);

  browser.network.site['/_expo/other.js'] = 'other';
  assert.equal(await words(worker.ask('/_expo/other.js')), 'other');
  assert.match((await words(worker.ask('/', { mode: 'navigate' }))) ?? '', /^page of/);
  assert.equal((await worker.ask('/day', { mode: 'navigate' }))?.status, 404);
  assert.deepEqual(browser.storedPaths(), stored);
});

test('a request to the api, or one that carries a token, is left to the browser', async () => {
  const browser = smallBrowser();
  const worker = await installBuild(browser, 'one');
  const signed_in = { headers: { Authorization: 'Bearer token-1' } };

  assert.equal(worker.ask('/api/babies'), undefined);
  assert.equal(worker.ask('/api/babies', signed_in), undefined);
  assert.equal(worker.ask('/api'), undefined);
  assert.equal(worker.ask('/API/babies', { mode: 'navigate' }), undefined);
  assert.equal(worker.ask('/api/babies', { mode: 'navigate' }), undefined);
  assert.equal(worker.ask('/icon.png', signed_in), undefined);
  assert.equal(worker.ask('/', { ...signed_in, mode: 'navigate' }), undefined);
  assert.equal(worker.ask('/sign-in', { method: 'POST', mode: 'navigate' }), undefined);
  assert.equal(worker.ask('/icon.png', { origin: 'https://elsewhere.example.test' }), undefined);
  assert.equal(worker.ask('/manifest.webmanifest'), undefined);
  assert.deepEqual(browser.network.sent, []);
});

test('without a connection every screen opens, from what was kept', async () => {
  const browser = smallBrowser();
  const worker = await installBuild(browser, 'one');
  browser.network.is_down = true;

  assert.equal(await words(worker.ask('/', { mode: 'navigate' })), 'page of /_expo/entry-one.js');
  assert.equal(
    await words(worker.ask('/day', { mode: 'navigate' })),
    'page of /_expo/entry-one.js',
  );
  assert.equal(await words(worker.ask('/_expo/day-one.js')), 'one');
  assert.equal(await words(worker.ask('/icon.png')), 'one');
});

test('a page that takes too long is replaced with the kept one', async () => {
  const browser = smallBrowser();
  const worker = await installBuild(browser, 'one');
  browser.network.is_slow = true;

  let page: string | undefined;
  const opening = words(worker.ask('/', { mode: 'navigate' })).then((text) => (page = text));
  await setImmediate();
  assert.equal(page, undefined);
  browser.passWaits();
  await opening;
  assert.equal(page, 'page of /_expo/entry-one.js');
});

test('a page from the server is preferred, so a new build is seen at once', async () => {
  const browser = smallBrowser();
  const worker = await installBuild(browser, 'one');
  browser.network.site = aBuild('two').site;

  assert.equal(await words(worker.ask('/', { mode: 'navigate' })), 'page of /_expo/entry-two.js');
  assert.equal(await words(worker.ask('/_expo/entry-two.js')), 'two');
});

test('a new build takes over, and an open page of the last one can still load its screens', async () => {
  const browser = smallBrowser();
  await installBuild(browser, 'one');
  const worker = await installBuild(browser, 'two');
  browser.network.is_down = true;

  assert.equal(await words(worker.ask('/', { mode: 'navigate' })), 'page of /_expo/entry-two.js');
  assert.equal(await words(worker.ask('/icon.png')), 'two');
  assert.equal(await words(worker.ask('/_expo/day-one.js')), 'one');
});

test('the build before the last is deleted', async () => {
  const browser = smallBrowser();
  await installBuild(browser, 'one');
  await installBuild(browser, 'two');
  await installBuild(browser, 'three');
  assert.deepEqual(Object.keys(browser.storedPaths()), ['app-shell-two', 'app-shell-three']);
});

test('a build that is deployed again is the newest again', async () => {
  const browser = smallBrowser();
  for (const name of ['one', 'two', 'one', 'three']) await installBuild(browser, name);
  assert.deepEqual(Object.keys(browser.storedPaths()), ['app-shell-one', 'app-shell-three']);
});

test('a build that cannot be kept whole is not kept at all', async () => {
  const browser = smallBrowser();
  await installBuild(browser, 'one');
  const { shell, site } = aBuild('two');
  const worker = browser.startWorker(shell);

  browser.network.site = { ...site, '/_expo/day-two.js': undefined as unknown as string };
  await assert.rejects(worker.install(), /Request failed/);
  browser.network.site = { ...site, '/': 'page of /_expo/entry-three.js' };
  await assert.rejects(worker.install(), /another build/);
  assert.deepEqual(Object.keys(browser.storedPaths()), ['app-shell-one']);
});

test('a page that asks is told the scripts of the newest build', async () => {
  const worker = await installBuild(smallBrowser(), 'one');
  assert.deepEqual(worker.whichBuild(), [{ page_scripts: ['/_expo/entry-one.js'] }]);
});
