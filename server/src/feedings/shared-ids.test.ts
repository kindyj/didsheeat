import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test, type TestContext } from 'node:test';

import { breastTimerListSchema, breastTimerSchema, feedingListSchema } from '@didsheeat/shared';

import { addCaregiver, type TestCaregiver } from '../testing/caregivers.ts';
import { addBaby, breastFeeding, breastTimer, TEST_NOW_MS } from '../testing/entries.ts';
import { startTestServer } from '../testing/test-server.ts';

// Ids are made on devices, so two households can hold the same ones. Each sees only its own rows.

const BABY_ID = randomUUID();
const TIMER_ID = randomUUID();
const TIMER_PATH = `/breast-timers/${TIMER_ID}`;

const ADA_TIMER = breastTimer(BABY_ID);
const EVE_TIMER = { ...ADA_TIMER, side: 'right', started_at_ms: TEST_NOW_MS + 5000 };

async function householdsWithSameIds(t: TestContext) {
  const server = await startTestServer();
  t.after(server.stop);
  const ada = addCaregiver(server, 'ada@example.test');
  const eve = addCaregiver(server, 'eve@example.test');
  const started = [];
  for (const [caregiver, timer] of [[ada, ADA_TIMER] as const, [eve, EVE_TIMER] as const]) {
    await addBaby(caregiver, BABY_ID);
    const response = await caregiver.api('PUT', TIMER_PATH, timer);
    started.push(breastTimerSchema.parse(await response.json()));
  }
  return { ada, eve, started };
}

const running = (timer: object) => ({ id: TIMER_ID, ...timer, has_switched_side: false });

async function listTimers(caregiver: TestCaregiver) {
  const response = await caregiver.api('GET', '/breast-timers');
  return breastTimerListSchema.parse(await response.json()).breast_timers;
}

async function listFeedingIds(caregiver: TestCaregiver) {
  const query = `baby_id=${BABY_ID}&from_ms=0&until_ms=${TEST_NOW_MS * 2}`;
  const response = await caregiver.api('GET', `/feedings?${query}`);
  return feedingListSchema.parse(await response.json()).feedings.map(({ id }) => id);
}

test('a list of feedings holds one household, though another has a baby of that id', async (t) => {
  const { ada, eve } = await householdsWithSameIds(t);
  const [ada_feeding_id, eve_feeding_id] = [randomUUID(), randomUUID()];
  await ada.api('PUT', `/feedings/${ada_feeding_id}`, breastFeeding(BABY_ID));
  await eve.api('PUT', `/feedings/${eve_feeding_id}`, breastFeeding(BABY_ID));

  assert.deepEqual(await listFeedingIds(ada), [ada_feeding_id]);
  assert.deepEqual(await listFeedingIds(eve), [eve_feeding_id]);
});

test('a list of timers holds one household', async (t) => {
  const { ada, eve } = await householdsWithSameIds(t);
  assert.deepEqual(await listTimers(ada), [running(ADA_TIMER)]);
  assert.deepEqual(await listTimers(eve), [running(EVE_TIMER)]);
});

test('starting a timer answers with the timer of that household', async (t) => {
  const { started } = await householdsWithSameIds(t);
  assert.deepEqual(started, [running(ADA_TIMER), running(EVE_TIMER)]);
});

test('stopping a timer leaves the timer of the other household running', async (t) => {
  const { ada, eve } = await householdsWithSameIds(t);
  await eve.api('PUT', `${TIMER_PATH}/stop`, { stopped_at_ms: TEST_NOW_MS + 9000 });
  assert.deepEqual(await listTimers(eve), []);
  assert.deepEqual(await listTimers(ada), [running(ADA_TIMER)]);
});
