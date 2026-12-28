import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createElement } from 'react';

import {
  BABY,
  memoryStorage,
  ouncesStorage,
  offline,
  OPENED_AT_MS,
  openScreen,
  refusal,
  smallServer,
} from '../testing/index.ts';
import { LogBottleScreen, LogBreastFeedingScreen } from './index.ts';

const MINUTE_MS = 60_000;

async function openForm(screen: typeof LogBottleScreen, storage = ouncesStorage()) {
  const server = smallServer();
  return {
    server,
    ...(await openScreen(createElement(screen), { token: 'token-1', server, storage })),
  };
}

test('a bottle typed in ounces is sent in millilitres', async () => {
  const { type, press, server, visited } = await openForm(LogBottleScreen);
  await press('Breast milk');
  await type('Amount in oz', '4');
  await press('From the freezer');
  await press('Save feeding');

  const [saved] = server.writes();
  assert.match(saved?.url ?? '', /\/api\/feedings\/[0-9a-f-]{36}$/);
  assert.deepEqual(saved?.body, {
    baby_id: BABY.id,
    occurred_at_ms: OPENED_AT_MS,
    utc_offset_mins: 0,
    note: null,
    updated_at_ms: OPENED_AT_MS,
    method: 'bottle',
    contents: 'breast_milk',
    volume_ml: 118,
    is_from_freezer: true,
  });
  assert.deepEqual(visited, ['dismissTo /']);
});

test('a caregiver who chose millilitres types them', async () => {
  const storage = memoryStorage(new Map([['display_units', 'metric']]));
  const { type, press, server } = await openForm(LogBottleScreen, storage);
  await press('Formula');
  await type('Amount in ml', '90');
  await press('Save feeding');
  const { volume_ml } = server.kept.feedings[0] as { volume_ml?: number };
  assert.equal(volume_ml, 90);
});

test('formula is never from the freezer, even when that was pressed for breast milk', async () => {
  const { text, type, press, server } = await openForm(LogBottleScreen);
  await press('Breast milk');
  await press('From the freezer');
  await press('Formula');
  assert.ok(!text().includes('From the freezer'));
  await type('Amount in oz', '2');
  await press('Save feeding');
  const { is_from_freezer } = server.kept.feedings[0] as { is_from_freezer?: boolean };
  assert.equal(is_from_freezer, false);
});

test('a bottle with something missing is not sent, and the form says what', async () => {
  const { text, type, press, server } = await openForm(LogBottleScreen);
  await press('Save feeding');
  assert.ok(text().includes('Choose what was in the bottle'));
  await press('Formula');
  await press('Save feeding');
  assert.ok(text().includes('Enter the amount'));
  await type('Amount in oz', '3');
  await type('Time', '3:10');
  await press('Save feeding');
  assert.ok(text().includes('am or pm'));
  await type('Time', '9:00 pm');
  await press('Save feeding');
  assert.ok(text().includes('has not come yet'));
  assert.deepEqual(server.writes(), []);
});

test('a save that fails keeps the form, and sends the same feeding when tried again', async () => {
  const { text, type, press, passTime, server, visited } = await openForm(LogBottleScreen);
  await press('Formula');
  await type('Amount in oz', '3.5');
  await type('Note (optional)', 'Sleepy');
  server.failure = offline;
  await press('Save feeding');
  assert.ok(text().includes('cannot be reached'));
  assert.deepEqual(visited, []);

  server.failure = () => refusal(400, 'That time is more than a day ahead.');
  await press('Save feeding');
  assert.ok(text().includes('That time is more than a day ahead.'));

  server.failure = undefined;
  await passTime(MINUTE_MS);
  await press('Save feeding');
  const [first, , last] = server.writes();
  assert.equal(last?.url, first?.url);
  assert.deepEqual(last?.body, {
    ...(first?.body as object),
    updated_at_ms: OPENED_AT_MS + MINUTE_MS,
  });
  assert.equal(server.kept.feedings.length, 1);
  assert.deepEqual(visited, ['dismissTo /']);
});

test('a finished breast feeding is entered by its side, duration and end', async () => {
  const { press, type, server } = await openForm(LogBreastFeedingScreen);
  await press('Both');
  await type('Minutes', '15');
  await type('Time it ended', '3:00 am');
  await press('Save feeding');
  assert.deepEqual(server.writes()[0]?.body, {
    baby_id: BABY.id,
    occurred_at_ms: Date.parse('2026-01-02T02:45:00Z'),
    utc_offset_mins: 0,
    note: null,
    updated_at_ms: OPENED_AT_MS,
    method: 'breast',
    side: 'both',
    duration_secs: 900,
  });
});
