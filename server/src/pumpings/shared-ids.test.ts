import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test, type TestContext } from 'node:test';

import {
  pumpingChangesSchema,
  pumpingListSchema,
  pumpingSchema,
  pumpingTimerListSchema,
  pumpingTimerSchema,
} from '@didsheeat/shared';

import { addCaregiver, type TestCaregiver } from '../testing/caregivers.ts';
import { partlyFrozenPumping, pumpingTimer, TEST_NOW_MS } from '../testing/entries.ts';
import { startTestServer } from '../testing/test-server.ts';

// Ids are made on devices, so two households can hold the same ones. Each sees only its own rows.

const PUMPING_ID = randomUUID();
const PATH = `/pumpings/${PUMPING_ID}`;

const ADA_PUMPING = { ...partlyFrozenPumping(), note: 'from Ada' };
const EVE_PUMPING = { ...partlyFrozenPumping(), note: 'from Eve' };

const TIMER_ID = randomUUID();
const TIMER_PATH = `/pumping-timers/${TIMER_ID}`;
const ADA_TIMER = pumpingTimer();
const EVE_TIMER = { ...ADA_TIMER, started_at_ms: TEST_NOW_MS + 5000 };

async function householdsWithSameIds(t: TestContext) {
  const server = await startTestServer();
  t.after(server.stop);
  const ada = addCaregiver(server, 'ada@example.test');
  const eve = addCaregiver(server, 'eve@example.test');
  for (const [caregiver, pumping, timer] of [
    [ada, ADA_PUMPING, ADA_TIMER] as const,
    [eve, EVE_PUMPING, EVE_TIMER] as const,
  ]) {
    await caregiver.api('PUT', PATH, pumping);
    await caregiver.api('PUT', TIMER_PATH, timer);
  }
  return { ada, eve };
}

async function listNotes(caregiver: TestCaregiver) {
  const query = `from_ms=0&until_ms=${TEST_NOW_MS * 2}`;
  const response = await caregiver.api('GET', `/pumpings?${query}`);
  return pumpingListSchema.parse(await response.json()).pumpings.map(({ note }) => note);
}

async function readChanges(caregiver: TestCaregiver) {
  const response = await caregiver.api('GET', '/pumpings/changes?since=0');
  return pumpingChangesSchema.parse(await response.json());
}

test('a list of pumpings holds one household', async (t) => {
  const { ada, eve } = await householdsWithSameIds(t);
  assert.deepEqual(await listNotes(ada), ['from Ada']);
  assert.deepEqual(await listNotes(eve), ['from Eve']);
});

test('a catch-up read of pumpings holds one household, whose changes are counted alone', async (t) => {
  const { ada, eve } = await householdsWithSameIds(t);
  for (const caregiver of [ada, eve]) {
    const { pumpings, next_since } = await readChanges(caregiver);
    assert.equal(pumpings.length, 1);
    assert.equal(next_since, 1);
  }
});

test('sending a pumping answers with the pumping of that household', async (t) => {
  const { ada, eve } = await householdsWithSameIds(t);
  for (const [caregiver, sent] of [[ada, ADA_PUMPING] as const, [eve, EVE_PUMPING] as const]) {
    const response = await caregiver.api('PUT', PATH, sent);
    assert.equal(pumpingSchema.parse(await response.json()).note, sent.note);
  }
});

test('deleting a pumping leaves the pumping of the other household', async (t) => {
  const { ada, eve } = await householdsWithSameIds(t);
  await eve.api('DELETE', `${PATH}?updated_at_ms=${TEST_NOW_MS + 1}`);
  assert.deepEqual(await listNotes(eve), []);
  assert.deepEqual(await listNotes(ada), ['from Ada']);
});

async function listTimers(caregiver: TestCaregiver) {
  const response = await caregiver.api('GET', '/pumping-timers');
  return pumpingTimerListSchema.parse(await response.json()).pumping_timers;
}

test('a list of timers holds one household', async (t) => {
  const { ada, eve } = await householdsWithSameIds(t);
  assert.deepEqual(await listTimers(ada), [{ ...ADA_TIMER, id: TIMER_ID }]);
  assert.deepEqual(await listTimers(eve), [{ ...EVE_TIMER, id: TIMER_ID }]);
});

test('starting a timer answers with the timer of that household', async (t) => {
  const { ada, eve } = await householdsWithSameIds(t);
  for (const [caregiver, timer] of [[ada, ADA_TIMER] as const, [eve, EVE_TIMER] as const]) {
    const response = await caregiver.api('PUT', TIMER_PATH, timer);
    assert.deepEqual(pumpingTimerSchema.parse(await response.json()), { ...timer, id: TIMER_ID });
  }
});

test('stopping a timer leaves the timer of the other household running', async (t) => {
  const { ada, eve } = await householdsWithSameIds(t);
  await eve.api('PUT', `${TIMER_PATH}/stop`, { stopped_at_ms: TEST_NOW_MS + 9000 });
  assert.deepEqual(await listTimers(eve), []);
  assert.deepEqual(await listTimers(ada), [{ ...ADA_TIMER, id: TIMER_ID }]);
});
