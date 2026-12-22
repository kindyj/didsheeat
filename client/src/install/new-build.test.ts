import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createElement } from 'react';

import { openScreen } from '../testing/index.ts';
import { NewBuildNotice } from './index.ts';
import { createNewBuild, newBuildFor, NO_NEW_BUILD } from './new-build.ts';

const ONE = { built_at_ms: 1, page_scripts: ['/_expo/entry-one.js'] };
const TWO = { built_at_ms: 2, page_scripts: ['/_expo/entry-two.js'] };

/** The browser's side: which build its worker keeps, and which one the site has now. */
function smallWorkers({ is_refused = false, open_build = ONE } = {}) {
  const listeners = new Map<string, (event: object) => void>();
  const seen = { registered: [] as unknown[], updates: 0, reloads: 0 };
  const site = { ...ONE, is_down: false };
  const answer = (build: unknown) =>
    listeners.get('message')?.(new MessageEvent('message', { ['data']: build }));
  const workers = {
    controller: null as { postMessage(): void } | null,
    async register(...asked: unknown[]) {
      seen.registered.push(asked);
      if (is_refused) throw new Error('refused');
      return {
        async update() {
          seen.updates += 1;
          if (site.is_down) throw new TypeError('Failed to fetch');
          takeOver();
        },
      };
    },
    addEventListener: (type: string, listener: (event: object) => void) =>
      listeners.set(type, listener),
  };
  /** The worker of the site's build starts to answer for the page. */
  function takeOver() {
    const { built_at_ms, page_scripts } = site;
    workers.controller = { postMessage: () => answer({ built_at_ms, page_scripts }) };
    listeners.get('controllerchange')?.({});
  }
  const new_build = createNewBuild({
    workers: workers as unknown as ServiceWorkerContainer,
    // A page may hold a script that is not the build's, put there on its way.
    open_build: { ...open_build, page_scripts: [...open_build.page_scripts, '/other.js'] },
    reload: () => (seen.reloads += 1),
  });
  return { new_build, seen, site, takeOver, answer };
}

test('the worker is registered once, for the whole site, past the browser cache', async () => {
  const { new_build, seen } = smallWorkers();
  await openScreen(createElement(NewBuildNotice), { new_build });
  new_build.watch();
  assert.deepEqual(seen.registered, [
    ['/app-shell-worker.js', { scope: '/', updateViaCache: 'none' }],
  ]);
});

test('an open app hears of a new build when it returns to the front, and updates when asked', async () => {
  const { new_build, seen, site, takeOver } = smallWorkers();
  const { text, press, changeAppState } = await openScreen(createElement(NewBuildNotice), {
    new_build,
  });
  takeOver();
  await changeAppState('active');
  assert.equal(seen.updates, 1);
  assert.equal(text(), '');

  Object.assign(site, TWO);
  await changeAppState('background');
  assert.equal(seen.updates, 1);
  await changeAppState('active');
  assert.equal(text(), 'A new version is ready. Update');
  assert.equal(seen.reloads, 0);
  await press('Update');
  assert.equal(seen.reloads, 1);
});

test('a page that is already of the new build says nothing when its worker takes over', async () => {
  const { new_build, takeOver } = smallWorkers();
  const { text, catchUp } = await openScreen(createElement(NewBuildNotice), { new_build });
  takeOver();
  await catchUp();
  assert.equal(text(), '');
});

test('a page of the newest build says nothing while the last build’s worker is still there', async () => {
  const { new_build, site, takeOver } = smallWorkers({ open_build: TWO });
  takeOver();
  const { text, changeAppState } = await openScreen(createElement(NewBuildNotice), { new_build });
  assert.equal(text(), '');
  // The new worker cannot be installed, so the old one goes on answering.
  await changeAppState('active');
  assert.equal(text(), '');

  Object.assign(site, TWO);
  await changeAppState('active');
  assert.equal(text(), '');
});

test('a build made again from the same screens is not offered', async () => {
  const { new_build, site, takeOver } = smallWorkers();
  const { text, catchUp } = await openScreen(createElement(NewBuildNotice), { new_build });
  site.built_at_ms = 2;
  takeOver();
  await catchUp();
  assert.equal(text(), '');
});

test('looking for a new build without a connection, or without a worker, changes nothing', async () => {
  const { new_build, site } = smallWorkers();
  const refused = smallWorkers({ is_refused: true });
  site.is_down = true;
  for (const each of [new_build, refused.new_build]) {
    each.watch();
    await each.check();
    assert.equal(each.isReady(), false);
  }
});

test('an answer in another shape is ignored', () => {
  const { new_build, answer } = smallWorkers();
  new_build.watch();
  answer('entry-two.js');
  answer({ page_scripts: TWO.page_scripts });
  answer({ built_at_ms: 2 });
  assert.equal(new_build.isReady(), false);
});

test('only a production build of the website has a worker', async (t) => {
  await openScreen(createElement(NewBuildNotice));
  const { NODE_ENV } = process.env;
  const setMode = (mode = '') => Object.assign(process.env, { NODE_ENV: mode });
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: {} });
  Object.assign(document, { scripts: [] });
  t.after(() => {
    setMode(NODE_ENV);
    Reflect.deleteProperty(navigator, 'serviceWorker');
  });

  setMode('development');
  assert.equal(newBuildFor('web'), NO_NEW_BUILD);
  setMode('production');
  assert.equal(newBuildFor('ios'), NO_NEW_BUILD);
  assert.notEqual(newBuildFor('web'), NO_NEW_BUILD);
});
