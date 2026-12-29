import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createElement } from 'react';

import { offline, OPENED_AT_MS, openScreen, ouncesStorage, smallServer } from '../testing/index.ts';
import { StashScreen } from './index.ts';

const STASH = { volume_ml: 1200, used_volume_ml: 700, has_enough_history: true };

const open = async (server = smallServer({ stash: STASH }), storage = ouncesStorage()) => ({
  server,
  ...(await openScreen(createElement(StashScreen), { token: 'token-1', server, storage })),
});

test('it shows the frozen milk and how long it lasts, and follows a change', async () => {
  const { text, server, passTime, catchUp } = await open();
  assert.ok(text().includes('40.6 oz'));
  assert.ok(text().includes('Lasts about 12 days'));
  server.kept.stash = { ...STASH, volume_ml: 500 };
  await passTime(30_000);
  await catchUp();
  assert.ok(text().includes('Lasts about 5 days'));
});

test('with too little history it says so', async () => {
  const { text } = await open(smallServer({ stash: { ...STASH, has_enough_history: false } }));
  assert.ok(text().includes('Too little history'));
  assert.ok(!text().includes('Lasts about'));
});

test('the recipe starts as 3 oz with 2 scoops, and a change is saved', async () => {
  const { text, field, type, press, server } = await open();
  assert.equal(field('Breast milk in oz').value, '3');
  assert.equal(field('Scoops of formula').value, '2');
  await type('Breast milk in oz', '4');
  await type('Scoops of formula', '3');
  await press('Save recipe');
  assert.deepEqual(
    server.writes().map(({ url, body }) => [new URL(url).pathname, body]),
    [
      [
        '/api/fortified-recipe',
        { milk_volume_ml: 118, formula_scoops: 3, updated_at_ms: OPENED_AT_MS },
      ],
    ],
  );
  assert.ok(text().includes('Saved.'));
  assert.equal(field('Breast milk in oz').value, '4');
  await type('Scoops of formula', '4');
  assert.ok(!text().includes('Saved.'));
});

test('a recipe that cannot be read is refused, and one not saved stays typed', async () => {
  const { text, field, type, press, server } = await open();
  await type('Breast milk in oz', 'some');
  await press('Save recipe');
  assert.ok(text().includes('Enter the breast milk in oz'));
  await type('Breast milk in oz', '4');
  for (const scoops of ['', '0', '1.5', '21']) {
    await type('Scoops of formula', scoops);
    await press('Save recipe');
    assert.ok(text().includes('Enter a whole number of scoops, from 1 to 20.'), scoops);
  }
  assert.deepEqual(server.writes(), []);
  await type('Scoops of formula', '20');
  server.failure = offline;
  await press('Save recipe');
  assert.ok(text().includes('cannot be reached'));
  assert.equal(field('Breast milk in oz').value, '4');
  server.failure = undefined;
  await press('Save recipe');
  assert.equal(server.kept.fortified_recipe.formula_scoops, 20);
});

test('a newer recipe of another caregiver is not said to be saved over', async () => {
  const server = smallServer({ stash: STASH });
  const newer = { milk_volume_ml: 60, formula_scoops: 1, updated_at_ms: OPENED_AT_MS + 5000 };
  const send: typeof fetch = async (url, init) =>
    init?.method === 'PUT' ? Response.json(newer) : server.send(url, init);
  const { text, press } = await open({ ...server, send });
  await press('Save recipe');
  assert.ok(text().includes('Another caregiver has changed this recipe since'));
  assert.ok(!text().includes('Saved.'));
});

test('it says that it is loading, and is read again on a press', async () => {
  const server = smallServer({ stash: STASH });
  const release = server.hold();
  const { text, press, catchUp } = await open(server);
  assert.ok(text().includes('Loading…'));
  server.failure = offline;
  release();
  await catchUp();
  assert.ok(text().includes('cannot be reached') && !text().includes('Loading…'));
  server.failure = undefined;
  await press('Try again');
  await catchUp();
  assert.ok(text().includes('Lasts about 12 days') && !text().includes('cannot be reached'));
  assert.ok(text().includes('Save recipe'));
});
