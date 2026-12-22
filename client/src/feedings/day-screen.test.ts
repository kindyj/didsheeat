import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createElement } from 'react';

import {
  bottleFeeding,
  breastFeeding,
  offline,
  OPENED_AT_MS,
  openScreen,
  smallServer,
} from '../testing/index.ts';
import { DayScreen } from './index.ts';

const HOUR_MS = 60 * 60 * 1000;

const BREAST = breastFeeding({ occurred_at_ms: OPENED_AT_MS - 2 * HOUR_MS });
const BOTTLE = bottleFeeding({
  occurred_at_ms: OPENED_AT_MS - HOUR_MS,
  volume_ml: 90,
  note: 'Sleepy',
  utc_offset_mins: -300,
  // By the clock of a device that is ahead of this one.
  updated_at_ms: OPENED_AT_MS + 5000,
});
const YESTERDAYS = bottleFeeding({
  id: '66666666-6666-4666-8666-666666666666',
  occurred_at_ms: OPENED_AT_MS - 12 * HOUR_MS,
  volume_ml: 118,
});

async function openDay() {
  const server = smallServer({ feedings: [YESTERDAYS, BREAST, BOTTLE] });
  const screen = createElement(DayScreen);
  return { server, ...(await openScreen(screen, { token: 'token-1', server })) };
}

test('today lists its feedings, the newest first, and adds them up', async () => {
  const { text } = await openDay();
  assert.ok(text().includes('2 feedings, 3.04 oz from bottles'));
  assert.ok(text().indexOf('2:10 am') < text().indexOf('1:10 am'));
  assert.ok(text().includes('3.04 oz of formula') && text().includes('Sleepy'));
  assert.ok(!text().includes('3:10 pm'));
});

test('the days before can be looked through, and the way back ends at today', async () => {
  const { text, press } = await openDay();
  assert.ok(!text().includes('Later day'));
  await press('Earlier day');
  assert.ok(text().includes('Yesterday'));
  assert.ok(text().includes('1 feeding, 4 oz from bottles'));
  await press('Earlier day');
  assert.ok(text().includes('Wed, Dec 31'));
  assert.ok(text().includes('No feedings'));
  await press('Later day');
  await press('Later day');
  assert.ok(text().includes('Today'));
});

test('the feedings of one day are never shown under the name of another', async () => {
  const { text, press, catchUp, server } = await openDay();
  const release = server.hold();
  await press('Earlier day');
  assert.ok(text().includes('Yesterday') && text().includes('Loading'));
  assert.ok(!text().includes('2:10 am') && !text().includes('from bottles'));
  release();
  await catchUp();
  assert.ok(text().includes('1 feeding, 4 oz from bottles'));
});

test('the day that a sign-in brings back is read', async () => {
  const server = smallServer({ feedings: [BREAST] });
  const { text } = await openScreen(createElement(DayScreen), {
    token: 'token-1',
    server,
    is_brought_by_guard: true,
  });
  assert.ok(text().includes('Left side, 10 min'));
});

test('an edit changes what was changed, and leaves the rest as it was', async () => {
  const { text, type, press, server } = await openDay();
  await press('2:10 am');
  await type('Amount in oz', '2');
  await press('Save changes');
  const { id, is_deleted, caregiver_id, ...unchanged } = BOTTLE;
  assert.deepEqual([is_deleted, caregiver_id], [false, null]);
  assert.ok(server.writes()[0]?.url.endsWith(`/feedings/${id}`));
  assert.deepEqual(server.writes()[0]?.body, {
    ...unchanged,
    volume_ml: 59,
    updated_at_ms: BOTTLE.updated_at_ms + 1,
  });
  assert.ok(text().includes('2 oz of formula'));
});

test('a new time for a feeding is by this device’s offset', async () => {
  const { type, press, server } = await openDay();
  await press('2:10 am');
  await type('Time', '2:30 am');
  await press('Save changes');
  const { occurred_at_ms, utc_offset_mins } = server.kept.feedings.at(-1) ?? {};
  assert.equal(occurred_at_ms, Date.parse('2026-01-02T02:30:00Z'));
  assert.equal(utc_offset_mins, 0);
});

test('a breast feeding keeps its seconds when only its side is edited', async () => {
  const server = smallServer({ feedings: [breastFeeding({ duration_secs: 754 })] });
  const { press } = await openScreen(createElement(DayScreen), { token: 'token-1', server });
  await press('3:10 am');
  await press('Right');
  await press('Save changes');
  const { side, duration_secs } = server.kept.feedings[0] as Partial<typeof BREAST>;
  assert.deepEqual([side, duration_secs], ['right', 754]);
});

test('deleting asks once first', async () => {
  const { text, press, server } = await openDay();
  await press('2:10 am');
  await press('Delete this feeding');
  assert.deepEqual(server.writes(), []);
  await press('Keep it');
  assert.deepEqual(server.writes(), []);

  await press('Delete this feeding');
  server.failure = offline;
  await press('Delete for good');
  assert.ok(text().includes('cannot be reached'));
  server.failure = undefined;
  await press('Delete for good');
  const { url } = server.writes()[1] ?? {};
  assert.ok(url?.endsWith(`/feedings/${BOTTLE.id}?updated_at_ms=${BOTTLE.updated_at_ms + 1}`));
  assert.ok(text().includes('1 feeding'));
  assert.ok(!text().includes('Sleepy'));
});

test('an edit that lost to another caregiver’s change says so', async () => {
  const { text, press, server } = await openDay();
  await press('2:10 am');
  const { id, baby_id } = BOTTLE;
  server.failure = () =>
    Response.json({ id, baby_id, is_deleted: true, updated_at_ms: OPENED_AT_MS });
  await press('Save changes');
  assert.ok(text().includes('Another caregiver deleted this feeding'));
});
