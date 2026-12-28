import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createElement } from 'react';

import { HomeScreen } from '../home/index.ts';
import {
  BABY,
  diaper,
  offline,
  OPENED_AT_MS,
  openScreen,
  refusal,
  smallServer,
} from '../testing/index.ts';
import { DayScreen } from '../timeline/index.ts';
import { dayDiapersText, describeDiaper } from './diaper-words.ts';

const MINUTE_MS = 60_000;

const open = async (screen: typeof HomeScreen, server = smallServer()) => ({
  server,
  ...(await openScreen(createElement(screen), { token: 'token-1', server })),
});

for (const [label, is_wet, is_dirty, words] of [
  ['Wet', true, false, /Last wet just now .*Last dirty None in the last 7 days/],
  ['Dirty', false, true, /Last wet None in the last 7 days Last dirty just now/],
  ['Both', true, true, /Last wet just now .*Last dirty just now/],
] as const) {
  test(`pressing ${label} on home logs a diaper at once`, async () => {
    const { text, press, server } = await open(HomeScreen);
    assert.ok(text().includes('None in the last 7 days'));
    await press(label);
    const [saved, ...others] = server.writes();
    assert.deepEqual(others, []);
    assert.match(saved?.url ?? '', /\/api\/diapers\/[0-9a-f-]{36}$/);
    assert.deepEqual(saved?.body, {
      baby_id: BABY.id,
      is_wet,
      is_dirty,
      occurred_at_ms: OPENED_AT_MS,
      utc_offset_mins: 0,
      note: null,
      updated_at_ms: OPENED_AT_MS,
    });
    assert.match(text(), words);
  });
}

test('a diaper that could not be saved is sent again as it was pressed', async () => {
  const { text, press, passTime, server } = await open(HomeScreen);
  server.failure = offline;
  await press('Dirty');
  assert.ok(text().includes('cannot be reached'));

  await passTime(5 * MINUTE_MS);
  server.failure = undefined;
  await press('Send the diaper again');
  const [first, second] = server.writes();
  assert.deepEqual(second, first);
  assert.equal(server.kept.diapers.length, 1);
  assert.ok(text().includes('Last dirty 5 min ago'));
});

test('a diaper that could not be saved can be given up', async () => {
  const { text, press, server } = await open(HomeScreen);
  server.failure = () => refusal(400, 'Not now.');
  await press('Wet');
  assert.ok(text().includes('Not now.'));
  server.failure = undefined;
  await press('Cancel');
  assert.ok(!text().includes('Not now.'));
  await press('Both');
  assert.equal(server.kept.diapers.length, 1);
  assert.notEqual(server.writes()[1]?.url, server.writes()[0]?.url);
});

test('a diaper’s kind, time and note are changed from the day', async () => {
  const saved = diaper({ occurred_at_ms: OPENED_AT_MS - 60 * MINUTE_MS });
  const { text, type, press, server } = await open(DayScreen, smallServer({ diapers: [saved] }));
  await press('2:10 am');
  await press('Both');
  await type('Time', '1:30 am');
  await type('Note (optional)', 'Rash cream');
  await press('Save changes');
  assert.deepEqual(server.writes()[0]?.body, {
    baby_id: BABY.id,
    is_wet: true,
    is_dirty: true,
    occurred_at_ms: Date.parse('2026-01-02T01:30:00Z'),
    utc_offset_mins: 0,
    note: 'Rash cream',
    updated_at_ms: OPENED_AT_MS + 1,
  });
  assert.ok(text().includes('Wet and dirty diaper') && text().includes('Rash cream'));
});

test('a diaper is deleted from the day, after asking once', async () => {
  const { text, press, server } = await open(DayScreen, smallServer({ diapers: [diaper({})] }));
  await press('3:10 am');
  await press('Delete this diaper');
  assert.deepEqual(server.writes(), []);
  await press('Delete for good');
  assert.equal(server.writes()[0]?.method, 'DELETE');
  assert.ok(text().includes('No diapers'));
});

test('a diaper that is both counts as a wet one and as a dirty one', () => {
  const wet = diaper({});
  const dirty = diaper({ is_wet: false, is_dirty: true });
  const both = diaper({ is_dirty: true });
  assert.equal(describeDiaper(both), 'Wet and dirty');
  assert.equal(dayDiapersText([]), 'No diapers');
  assert.equal(dayDiapersText([both]), '1 diaper, 1 wet and 1 dirty');
  assert.equal(dayDiapersText([wet, both, dirty]), '3 diapers, 2 wet and 2 dirty');
  assert.equal(dayDiapersText([wet, wet]), '2 diapers, 2 wet and 0 dirty');
});
