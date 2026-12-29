import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createElement } from 'react';

import { openScreen, ouncesStorage, refusal, smallServer } from '../testing/index.ts';
import { LogWeighInScreen } from './index.ts';

/** The server's words for a write that left out a field, as in `server/src/reply-error.ts`. */
const LOAD_AGAIN =
  'Nothing was saved, because this version is out of date. Load the page again, or update the app, then try again.';

test('a save refused for a missing field says to load again, and keeps the form', async () => {
  const kept = smallServer();
  const send: typeof fetch = async (url, init) =>
    init?.method === 'PUT' ? refusal(400, LOAD_AGAIN) : kept.send(url, init);
  const { text, type, press, field, catchUp, visited } = await openScreen(
    createElement(LogWeighInScreen),
    {
      token: 'token-1',
      server: { requests: kept.requests, send },
      storage: ouncesStorage(),
    },
  );
  await type('Pounds', '7');
  await type('Ounces', '8');
  await press('Clothed');
  await press('Save weigh-in');
  await catchUp();

  assert.ok(text().includes(LOAD_AGAIN));
  assert.equal(field('Pounds').value, '7');
  assert.deepEqual(visited, []);
});
