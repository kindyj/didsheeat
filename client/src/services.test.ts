import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import type { Services } from './services.ts';

test('the website, once built, registers its service worker', async () => {
  // `services.ts` looks at what it runs on as it is loaded, so this comes first.
  const registered: string[] = [];
  const workers = {
    controller: null,
    addEventListener: () => undefined,
    register: async (path: string) => registered.push(path),
  };
  Object.defineProperty(navigator, 'serviceWorker', { value: workers });
  Object.assign(globalThis, { document: { scripts: [], querySelector: () => null } });
  Object.assign(process.env, { NODE_ENV: 'production' });
  const { useServices } = await import('./services.ts');

  let services: Services | undefined;
  function ReadServices() {
    services = useServices();
    return null;
  }
  renderToStaticMarkup(createElement(ReadServices));
  services?.new_build.watch();
  assert.deepEqual(registered, ['/app-shell-worker.js']);
});
