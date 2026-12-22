import assert from 'node:assert/strict';
import { test } from 'node:test';

import { movableClock } from '../ports/fixed-clock.ts';
import { ANOTHER_KEY, publishedKey, standInGoogle } from '../testing/google.ts';
import { TEST_NOW } from '../testing/test-server.ts';
import { googleKeys } from './google-keys.ts';

const MINUTE_SECS = 60;
const DAY_SECS = 24 * 60 * MINUTE_SECS;

function startKeys({ max_age_secs = 3600 } = {}) {
  const google = standInGoogle();
  google.key_set = { ...google.key_set, max_age_secs };
  const clock = movableClock(TEST_NOW);
  return {
    google,
    findKey: googleKeys({ google, clock }),
    wait: (secs: number) => clock.advance(secs * 1000),
  };
}

test('keeps the key set for as long as Google allows, then asks again', async () => {
  const { google, findKey, wait } = startKeys({ max_age_secs: 3600 });
  assert.ok(await findKey('key-1'));
  wait(3599);
  assert.ok(await findKey('key-1'));
  assert.equal(google.key_fetches, 1);
  wait(1);
  assert.ok(await findKey('key-1'));
  assert.equal(google.key_fetches, 2);
});

test('keeps the key set for a day at most', async () => {
  const { google, findKey, wait } = startKeys({ max_age_secs: 30 * DAY_SECS });
  await findKey('key-1');
  wait(DAY_SECS - 1);
  await findKey('key-1');
  assert.equal(google.key_fetches, 1);
  wait(1);
  await findKey('key-1');
  assert.equal(google.key_fetches, 2);
});

test('asks at most once a minute, though Google allows no keeping', async () => {
  const { google, findKey, wait } = startKeys({ max_age_secs: 0 });
  await findKey('key-1');
  wait(MINUTE_SECS - 1);
  assert.ok(await findKey('key-1'));
  assert.equal(google.key_fetches, 1);
  wait(1);
  await findKey('key-1');
  assert.equal(google.key_fetches, 2);
});

test('asks again once for a key it does not have, and not again for a minute', async () => {
  const { google, findKey, wait } = startKeys();
  await findKey('key-1');
  wait(MINUTE_SECS);

  for (let asked = 0; asked < 10; asked += 1) assert.equal(await findKey('key-9'), undefined);
  assert.equal(google.key_fetches, 2);

  wait(MINUTE_SECS);
  google.key_set = { ...google.key_set, keys: [publishedKey('key-9', ANOTHER_KEY.publicKey)] };
  assert.ok(await findKey('key-9'));
  assert.equal(google.key_fetches, 3);
});

test('a key Google has withdrawn stops working once the key set is asked for again', async () => {
  const { google, findKey, wait } = startKeys({ max_age_secs: 3600 });
  await findKey('key-1');
  google.key_set = { ...google.key_set, keys: [publishedKey('key-2', ANOTHER_KEY.publicKey)] };
  wait(3600);
  assert.equal(await findKey('key-1'), undefined);
});

test('requests that wait for the key set together ask for it once', async () => {
  const { google, findKey } = startKeys();
  const found = await Promise.all(['key-1', 'key-9', 'key-1'].map(findKey));
  assert.deepEqual(found.map(Boolean), [true, false, true]);
  assert.equal(google.key_fetches, 1);
});

test('a failure is thrown and not kept', async () => {
  const { google, findKey } = startKeys();
  const { fetchKeySet } = google;
  google.fetchKeySet = async () => {
    throw new Error('Google is down');
  };
  await assert.rejects(findKey('key-1'), /Google is down/);
  google.fetchKeySet = fetchKeySet;
  assert.ok(await findKey('key-1'));
});
