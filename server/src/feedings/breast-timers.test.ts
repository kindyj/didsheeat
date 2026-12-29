import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test, type TestContext } from 'node:test';

import { breastTimerListSchema, feedingSchema } from '@didsheeat/shared';

import { addCaregiver, type TestCaregiver } from '../testing/caregivers.ts';
import { addBaby, breastFeeding, breastTimer, TEST_NOW_MS } from '../testing/entries.ts';
import { startTestServer } from '../testing/test-server.ts';

async function serverWithTimer(t: TestContext) {
  const server = await startTestServer();
  t.after(server.stop);
  const ada = addCaregiver(server, 'ada@example.test');
  const bob = addCaregiver(server, 'bob@example.test', ada.household_id);
  const baby_id = await addBaby(ada);
  const path = `/breast-timers/${randomUUID()}`;
  assert.equal((await ada.api('PUT', path, breastTimer(baby_id))).status, 200);
  return { server, ada, bob, baby_id, path, id: path.slice('/breast-timers/'.length) };
}

async function listTimers(caregiver: TestCaregiver) {
  const response = await caregiver.api('GET', '/breast-timers');
  return breastTimerListSchema.parse(await response.json()).breast_timers;
}

const switched = (baby_id: string) => ({
  ...breastTimer(baby_id),
  side: 'right',
  updated_at_ms: TEST_NOW_MS + 60_000,
});

test('a running timer is seen by every caregiver, and starting it twice leaves one', async (t) => {
  const { ada, bob, baby_id, path, id } = await serverWithTimer(t);
  await ada.api('PUT', path, breastTimer(baby_id));
  assert.deepEqual(await listTimers(bob), [
    { id, ...breastTimer(baby_id), has_switched_side: false },
  ]);
});

test('switching side is remembered, and an older start does not undo it', async (t) => {
  const { ada, bob, baby_id, path, id } = await serverWithTimer(t);
  await bob.api('PUT', path, switched(baby_id));
  await ada.api('PUT', path, breastTimer(baby_id));
  assert.deepEqual(await listTimers(ada), [{ id, ...switched(baby_id), has_switched_side: true }]);
});

test('another change to a timer in the same millisecond changes nothing', async (t) => {
  const { ada, baby_id, path, id } = await serverWithTimer(t);
  await ada.api('PUT', path, { ...breastTimer(baby_id), side: 'right' });
  assert.deepEqual(await listTimers(ada), [
    { id, ...breastTimer(baby_id), has_switched_side: false },
  ]);
});

test('stopping writes the feeding, and stopping again answers with the same one', async (t) => {
  const { server, bob, ada, baby_id, path, id } = await serverWithTimer(t);
  const stop = { stopped_at_ms: TEST_NOW_MS + 90_400 };

  const response = await bob.api('PUT', `${path}/stop`, stop);

  assert.equal(response.status, 200);
  const feeding = feedingSchema.parse(await response.json());
  assert.deepEqual(feeding, {
    id,
    baby_id,
    is_deleted: false,
    caregiver_id: bob.id,
    occurred_at_ms: TEST_NOW_MS,
    utc_offset_mins: -300,
    note: null,
    updated_at_ms: TEST_NOW_MS + 90_400,
    method: 'breast',
    side: 'left',
    duration_secs: 90,
    recipe_milk_volume_ml: null,
    recipe_formula_scoops: null,
  });
  assert.deepEqual(await listTimers(ada), []);
  const again = await ada.api('PUT', `${path}/stop`, { stopped_at_ms: TEST_NOW_MS + 95_000 });
  assert.deepEqual(feedingSchema.parse(await again.json()), feeding);
  assert.equal(server.database.all('SELECT id FROM feedings').length, 1);
});

test('stopping after a switch writes both sides', async (t) => {
  const { ada, baby_id, path } = await serverWithTimer(t);
  await ada.api('PUT', path, switched(baby_id));
  const response = await ada.api('PUT', `${path}/stop`, { stopped_at_ms: TEST_NOW_MS + 90_000 });
  assert.match(await response.text(), /"side":"both"/);
});

test('a start or a switch that arrives after the stop does not start it again', async (t) => {
  const { ada, bob, baby_id, path } = await serverWithTimer(t);
  await bob.api('PUT', `${path}/stop`, { stopped_at_ms: TEST_NOW_MS + 1000 });
  assert.equal((await ada.api('PUT', path, switched(baby_id))).status, 409);
  assert.deepEqual(await listTimers(ada), []);
});

test('a stop by a device whose clock is behind writes no time, not a negative one', async (t) => {
  const { bob, path } = await serverWithTimer(t);
  const response = await bob.api('PUT', `${path}/stop`, { stopped_at_ms: TEST_NOW_MS - 5000 });
  assert.match(await response.text(), /"duration_secs":0/);
});

test('a timer stops at 24 hours at the latest, and is still there to stop earlier', async (t) => {
  const { server, ada, path } = await serverWithTimer(t);
  const day_ms = 24 * 60 * 60 * 1000;
  // So that the server does not take the stop for a time in the future.
  server.clock.advance(day_ms);

  const refused = await ada.api('PUT', `${path}/stop`, {
    stopped_at_ms: TEST_NOW_MS + day_ms + 1000,
  });

  assert.equal(refused.status, 400);
  assert.equal((await listTimers(ada)).length, 1);
  const stopped = await ada.api('PUT', `${path}/stop`, { stopped_at_ms: TEST_NOW_MS + day_ms });
  assert.match(await stopped.text(), /"duration_secs":86400/);
});

test('a feeding already saved under the id of a timer is kept when it stops', async (t) => {
  const { ada, baby_id, path, id } = await serverWithTimer(t);
  await ada.api('PUT', `/feedings/${id}`, breastFeeding(baby_id, TEST_NOW_MS + 2000));
  const response = await ada.api('PUT', `${path}/stop`, { stopped_at_ms: TEST_NOW_MS + 1000 });
  assert.match(await response.text(), /a breast note/);
  assert.deepEqual(await listTimers(ada), []);
});

test('a timer is refused for an unknown baby or a far-future change, and a stop of nothing', async (t) => {
  const { ada, baby_id, path } = await serverWithTimer(t);
  const new_path = `/breast-timers/${randomUUID()}`;
  const stop = { stopped_at_ms: TEST_NOW_MS };
  const far_future_ms = TEST_NOW_MS * 2;
  assert.equal((await ada.api('PUT', new_path, breastTimer(randomUUID()))).status, 404);
  assert.equal((await ada.api('PUT', `${new_path}/stop`, stop)).status, 404);
  const late_start = { ...breastTimer(baby_id), updated_at_ms: far_future_ms };
  assert.equal((await ada.api('PUT', new_path, late_start)).status, 400);
  const future_start = { ...breastTimer(baby_id), started_at_ms: far_future_ms };
  assert.equal((await ada.api('PUT', new_path, future_start)).status, 400);
  const late_stop = { stopped_at_ms: far_future_ms };
  assert.equal((await ada.api('PUT', `${path}/stop`, late_stop)).status, 400);
  assert.equal((await listTimers(ada)).length, 1);
});
