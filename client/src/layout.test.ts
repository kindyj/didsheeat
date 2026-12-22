import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import RootLayout from './app/_layout.tsx';
import { openScreen } from './testing/index.ts';

test('a signed-out visitor is sent to sign in', async () => {
  const { page } = await openScreen(createElement(RootLayout));
  const open_screens = ['sign-in', 'sign-up', 'forgot-password', 'check-your-email'];
  const listed = open_screens.map((name) => `<li>${name}</li>`).join('');
  assert.equal(page, `<ul><li>blocked, go to sign-in</li>${listed}</ul>`);
});

test('a signed-in caregiver is sent home from the screens for signing in', async () => {
  const { page } = await openScreen(createElement(RootLayout), { token: 'token-1' });
  assert.equal(page, '<ul><li>index</li><li>blocked, go to index</li></ul>');
});

test('nothing is shown until the device knows whether it is signed in', () => {
  assert.equal(renderToStaticMarkup(createElement(RootLayout)), '');
});
