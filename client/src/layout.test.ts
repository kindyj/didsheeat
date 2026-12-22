import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import RootLayout from './app/_layout.tsx';
import { createSignOuts } from './auth/index.ts';
import { memoryStorage, noContent, openScreen } from './testing/index.ts';

const layout = createElement(RootLayout);

test('a signed-out visitor is sent to sign in when the app opens', async () => {
  const { text } = await openScreen(layout, { is_app_start: true });
  assert.equal(text(), 'blocked, go to  sign-in sign-in sign-up forgot-password check-your-email');
});

test('a signed-in caregiver opens the app at home, not at the screens for signing in', async () => {
  const { text } = await openScreen(layout, { token: 'token-1', is_app_start: true });
  assert.equal(text(), 'index blocked, go to  index');
});

test('nothing is shown until the device knows whether it is signed in', () => {
  assert.equal(renderToStaticMarkup(layout), '');
});

test('a kept sign-out is sent when the app opens, and when it returns to the front', async () => {
  const storage = memoryStorage();
  const signOut = () => Promise.reject(new Error('never called'));
  const { add } = createSignOuts({ storage, signOut });
  await add('token-0');
  const { requests, changeAppState } = await openScreen(layout, {
    storage,
    is_app_start: true,
    replies: [new TypeError('Failed to fetch'), new TypeError('Failed to fetch'), noContent()],
  });
  assert.equal(requests.length, 1);

  await changeAppState('background');
  assert.equal(requests.length, 1);
  await changeAppState('active');
  assert.equal(requests.length, 2);
  await changeAppState('active');
  await changeAppState('active');
  assert.deepEqual(
    requests.map(({ url, token }) => [url, token]),
    Array(3).fill(['https://example.test/api/sign-out', 'Bearer token-0']),
  );
});
