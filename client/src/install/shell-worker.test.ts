import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { test } from 'node:test';

import { GOOGLE_RETURN_PATH } from '@didsheeat/shared';

import { smallBrowser } from './small-browser.ts';

const BUILT_AT_MS = { one: 1, two: 2, three: 3 };

/** A build's worker, and the site as the server sends it. */
function aBuild(name: keyof typeof BUILT_AT_MS) {
  const built_at_ms = BUILT_AT_MS[name];
  const script = `/_expo/entry-${name}.js`;
  const screen = `/_expo/day-${name}.js`;
  return {
    shell: {
      built_at_ms,
      files: ['/', script, screen, '/icon.png'],
      page_scripts: [script],
      server_pages: [GOOGLE_RETURN_PATH],
    },
    site: {
      '/': `<meta content="${built_at_ms}" /> page ${name}`,
      [script]: name,
      [screen]: name,
      '/icon.png': name,
    },
  };
}

const PAGE_ONE = aBuild('one').site['/'];
const PAGE_TWO = aBuild('two').site['/'];

type Browser = ReturnType<typeof smallBrowser>;

async function installBuild({ network, startWorker }: Browser, name: keyof typeof BUILT_AT_MS) {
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
    'app-shell-1': ['/', '/_expo/day-one.js', '/_expo/entry-one.js', '/icon.png'],
  };
  assert.deepEqual(browser.storedPaths(), stored);

  browser.network.site['/_expo/other.js'] = 'other';
  assert.equal(await words(worker.ask('/_expo/other.js')), 'other');
  assert.match((await words(worker.ask('/', { mode: 'navigate' }))) ?? '', /page one$/);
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

test('the page Google returns to is left to the browser, whatever the connection', async () => {
  const browser = smallBrowser();
  const worker = await installBuild(browser, 'one');
  const mode = 'navigate';

  for (const connection of [{}, { is_slow: true }, { is_down: true }]) {
    Object.assign(browser.network, { is_slow: false, is_down: false, ...connection });
    for (const end of ['', '/', '?code=1&state=2', '/?code=1&state=2']) {
      assert.equal(worker.ask(GOOGLE_RETURN_PATH + end, { mode }), undefined, end);
    }
    assert.equal(worker.ask(GOOGLE_RETURN_PATH.toUpperCase(), { mode }), undefined);
  }
  assert.deepEqual(browser.network.sent, []);
  assert.notEqual(worker.ask('/sign-in', { mode }), undefined);
});

test('without a connection every screen opens, from what was kept', async () => {
  const browser = smallBrowser();
  const worker = await installBuild(browser, 'one');
  browser.network.is_down = true;

  assert.equal(await words(worker.ask('/', { mode: 'navigate' })), PAGE_ONE);
  assert.equal(await words(worker.ask('/day', { mode: 'navigate' })), PAGE_ONE);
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
  browser.passWaits(3999);
  await setImmediate();
  assert.equal(page, undefined);
  browser.passWaits(4000);
  await opening;
  assert.equal(page, PAGE_ONE);
});

test('a page from the server is preferred, so a new build is seen at once', async () => {
  const browser = smallBrowser();
  const worker = await installBuild(browser, 'one');
  browser.network.site = aBuild('two').site;

  assert.equal(await words(worker.ask('/', { mode: 'navigate' })), PAGE_TWO);
  assert.equal(await words(worker.ask('/_expo/entry-two.js')), 'two');
});

test('a new build takes over, and an open page of the last one can still load its screens', async () => {
  const browser = smallBrowser();
  await installBuild(browser, 'one');
  const worker = await installBuild(browser, 'two');
  browser.network.is_down = true;

  assert.equal(await words(worker.ask('/', { mode: 'navigate' })), PAGE_TWO);
  assert.equal(await words(worker.ask('/icon.png')), 'two');
  assert.equal(await words(worker.ask('/_expo/day-one.js')), 'one');
});

test('the build before the last is deleted', async () => {
  const browser = smallBrowser();
  await installBuild(browser, 'one');
  await installBuild(browser, 'two');
  await installBuild(browser, 'three');
  assert.deepEqual(Object.keys(browser.storedPaths()), ['app-shell-2', 'app-shell-3']);
});

test('a new build is asked of the server past the browser cache, and takes over at once', async () => {
  const browser = smallBrowser();
  await installBuild(browser, 'one');
  assert.deepEqual(browser.asked, ['files with no-cache', 'skipWaiting', 'claim']);
});

test('a build that cannot be kept whole is not kept at all', async () => {
  const browser = smallBrowser();
  await installBuild(browser, 'one');
  const { shell, site } = aBuild('two');
  const worker = browser.startWorker(shell);

  browser.network.site = { ...site, '/_expo/day-two.js': undefined as unknown as string };
  await assert.rejects(worker.install(), /Request failed/);
  browser.network.site = { ...site, '/': aBuild('three').site['/'] };
  await assert.rejects(worker.install(), /another build/);
  // Only the first build's worker took over.
  assert.equal(browser.asked.filter((what) => what === 'skipWaiting').length, 1);
  assert.deepEqual(Object.keys(browser.storedPaths()), ['app-shell-1']);
});

test('a page that asks is told when the build was made, and its scripts', async () => {
  const worker = await installBuild(smallBrowser(), 'one');
  assert.deepEqual(worker.whichBuild(), [
    { built_at_ms: 1, page_scripts: ['/_expo/entry-one.js'] },
  ]);
});
