import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createElement } from 'react';

import {
  memoryStorage,
  ouncesStorage,
  offline,
  OPENED_AT_MS,
  openScreen,
  pumping,
  smallServer,
} from '../testing/index.ts';
import { DayScreen } from '../timeline/index.ts';
import { LogPumpingScreen } from './index.ts';

const open = async (
  screen: typeof DayScreen,
  server = smallServer(),
  storage = ouncesStorage(),
) => ({
  server,
  ...(await openScreen(createElement(screen), { token: 'token-1', server, storage })),
});

test('the form is titled by what it does', async () => {
  const { text } = await open(LogPumpingScreen);
  assert.ok(text().includes('Log a pumping'));
});

test('a finished pumping is entered by its amounts, duration and end', async () => {
  const { type, press, server, visited } = await open(LogPumpingScreen);
  await type('Left side in oz', '2');
  await type('Right side in oz', '0');
  await type('Minutes', '10');
  await type('Time it ended', '3:00 am');
  await type('Note (optional)', 'At work');
  await press('Save pumping');
  assert.match(server.writes()[0]?.url ?? '', /\/api\/pumpings\/[0-9a-f-]{36}$/);
  assert.deepEqual(server.writes()[0]?.body, {
    left_volume_ml: 59,
    right_volume_ml: 0,
    frozen_volume_ml: null,
    duration_secs: 600,
    occurred_at_ms: Date.parse('2026-01-02T02:50:00Z'),
    utc_offset_mins: 0,
    note: 'At work',
    updated_at_ms: OPENED_AT_MS,
  });
  assert.deepEqual(visited, ['dismissTo /']);
});

test('the frozen amount is asked for once there is milk to freeze, and dropped with it', async () => {
  const { text, type, press, server } = await open(LogPumpingScreen);
  assert.ok(!text().includes('Frozen'));
  await type('Left side in oz', '0');
  assert.ok(!text().includes('Frozen'));
  await type('Left side in oz', '2');
  await type('Frozen in oz (optional)', '3');
  await type('Minutes', '10');
  await press('Save pumping');
  assert.ok(text().includes('more than was pumped'));
  assert.deepEqual(server.writes(), []);

  await type('Left side in oz', '');
  assert.ok(!text().includes('Frozen'));
  await press('Save pumping');
  const { left_volume_ml, frozen_volume_ml } = server.kept.pumpings[0] ?? {};
  assert.deepEqual([left_volume_ml, frozen_volume_ml], [null, null]);
});

test('an amount that cannot be read is refused, and a save that fails is sent again', async () => {
  const storage = memoryStorage(new Map([['display_units', 'metric']]));
  const { text, type, press, server } = await open(LogPumpingScreen, smallServer(), storage);
  await type('Right side in ml', 'some');
  await press('Save pumping');
  assert.ok(text().includes('Enter the right side in ml'));
  await type('Right side in ml', '90');
  await type('Minutes', '10');
  server.failure = offline;
  await press('Save pumping');
  assert.ok(text().includes('cannot be reached'));
  server.failure = undefined;
  await press('Save pumping');
  assert.equal(server.writes()[1]?.url, server.writes()[0]?.url);
  assert.equal(server.kept.pumpings.length, 1);
});

test('a pumping whose note is edited keeps its amounts and its seconds', async () => {
  const saved = pumping({
    left_volume_ml: 44,
    right_volume_ml: 44,
    frozen_volume_ml: 88,
    duration_secs: 754,
  });
  const { type, press, server } = await open(DayScreen, smallServer({ pumpings: [saved] }));
  await press('3:10 am');
  await type('Note (optional)', 'Tired');
  await press('Save changes');
  const kept = server.kept.pumpings[0];
  assert.deepEqual(kept, { ...saved, note: 'Tired', updated_at_ms: OPENED_AT_MS + 1 });
});

test('a pumping is deleted from the day', async () => {
  const { text, press } = await open(DayScreen, smallServer({ pumpings: [pumping({})] }));
  await press('3:10 am');
  await press('Delete this pumping');
  await press('Delete for good');
  assert.ok(!text().includes('Pumped'));
});
