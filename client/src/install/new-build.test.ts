import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createElement } from 'react';

import { openScreen } from '../testing/index.ts';
import { NewBuildNotice } from './index.ts';
import { createNewBuild, newBuildFor, NO_NEW_BUILD } from './new-build.ts';

/** The browser's side: which build its worker keeps, and which one the site has now. */
function smallWorkers({ is_refused = false } = {}) {
  const listeners = new Map<string, (event: object) => void>();
  const seen = { registered: [] as unknown[], updates: 0, reloads: 0 };
  const site = { page_scripts: ['/_expo/entry-one.js'], is_down: false };
  const answer = (page_scripts: unknown) =>
    listeners.get('message')?.(new MessageEvent('message', { ['data']: { page_scripts } }));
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
    const { page_scripts } = site;
    workers.controller = { postMessage: () => answer(page_scripts) };
    listeners.get('controllerchange')?.({});
  }
  const new_build = createNewBuild({
    workers: workers as unknown as ServiceWorkerContainer,
    open_scripts: ['/_expo/entry-one.js', '/cdn-cgi/other.js'],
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

  site.page_scripts = ['/_expo/entry-two.js'];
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
  answer(undefined);
  assert.equal(new_build.isReady(), false);
});

test('there is no worker on an iPhone, nor while the site is being developed', () => {
  assert.equal(newBuildFor('ios'), NO_NEW_BUILD);
  assert.equal(newBuildFor('web'), NO_NEW_BUILD);
});
