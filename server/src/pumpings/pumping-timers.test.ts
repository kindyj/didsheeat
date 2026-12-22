import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test, type TestContext } from 'node:test';

import { pumpingSchema, pumpingTimerListSchema } from '@didsheeat/shared';

import { addCaregiver, type TestCaregiver } from '../testing/caregivers.ts';
import { partlyFrozenPumping, pumpingTimer, TEST_NOW_MS } from '../testing/entries.ts';
import { startTestServer } from '../testing/test-server.ts';

async function serverWithTimer(t: TestContext) {
  const server = await startTestServer();
  t.after(server.stop);
  const ada = addCaregiver(server, 'ada@example.test');
  const bob = addCaregiver(server, 'bob@example.test', ada.household_id);
  const id = randomUUID();
  const path = `/pumping-timers/${id}`;
  assert.equal((await ada.api('PUT', path, pumpingTimer())).status, 200);
  return { server, ada, bob, path, id };
}

async function listTimers(caregiver: TestCaregiver) {
  const response = await caregiver.api('GET', '/pumping-timers');
  return pumpingTimerListSchema.parse(await response.json()).pumping_timers;
}

const CORRECTED_TIMER = {
  started_at_ms: TEST_NOW_MS - 60_000,
  utc_offset_mins: 60,
  updated_at_ms: TEST_NOW_MS + 1,
};

test('a running timer is seen by every caregiver, and starting it twice leaves one', async (t) => {
  const { ada, bob, path, id } = await serverWithTimer(t);
  await ada.api('PUT', path, pumpingTimer());
  assert.deepEqual(await listTimers(bob), [{ id, ...pumpingTimer() }]);
});

test('the start can be corrected, and an older start does not undo it', async (t) => {
  const { ada, bob, path, id } = await serverWithTimer(t);
  await bob.api('PUT', path, CORRECTED_TIMER);
  await ada.api('PUT', path, pumpingTimer());
  assert.deepEqual(await listTimers(ada), [{ id, ...CORRECTED_TIMER }]);
});

test('another change to a timer in the same millisecond changes nothing', async (t) => {
  const { ada, path, id } = await serverWithTimer(t);
  await ada.api('PUT', path, { ...CORRECTED_TIMER, updated_at_ms: TEST_NOW_MS });
  assert.deepEqual(await listTimers(ada), [{ id, ...pumpingTimer() }]);
});

test('stopping writes the pumping, and stopping again answers with the same one', async (t) => {
  const { server, ada, bob, path, id } = await serverWithTimer(t);

  const response = await bob.api('PUT', `${path}/stop`, { stopped_at_ms: TEST_NOW_MS + 90_400 });

  assert.equal(response.status, 200);
  const pumping = pumpingSchema.parse(await response.json());
  assert.deepEqual(pumping, {
    id,
    is_deleted: false,
    caregiver_id: bob.id,
    occurred_at_ms: TEST_NOW_MS,
    utc_offset_mins: -300,
    note: null,
    updated_at_ms: TEST_NOW_MS + 90_400,
    left_volume_ml: null,
    right_volume_ml: null,
    frozen_volume_ml: null,
    duration_secs: 90,
  });
  assert.deepEqual(await listTimers(ada), []);
  const again = await ada.api('PUT', `${path}/stop`, { stopped_at_ms: TEST_NOW_MS + 95_000 });
  assert.deepEqual(pumpingSchema.parse(await again.json()), pumping);
  assert.equal(server.database.all('SELECT id FROM pumpings').length, 1);
});

test('the volumes are added to the pumping once it has stopped', async (t) => {
  const { ada, path, id } = await serverWithTimer(t);
  await ada.api('PUT', `${path}/stop`, { stopped_at_ms: TEST_NOW_MS + 1000 });
  const measured = partlyFrozenPumping(TEST_NOW_MS + 2000);
  const response = await ada.api('PUT', `/pumpings/${id}`, measured);
  assert.equal(pumpingSchema.parse(await response.json()).left_volume_ml, 80);
});

test('a start that arrives after the stop does not start it again', async (t) => {
  const { ada, bob, path } = await serverWithTimer(t);
  await bob.api('PUT', `${path}/stop`, { stopped_at_ms: TEST_NOW_MS + 1000 });
  assert.equal((await ada.api('PUT', path, CORRECTED_TIMER)).status, 409);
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

test('a pumping already saved under the id of a timer is kept when it stops', async (t) => {
  const { ada, path, id } = await serverWithTimer(t);
  await ada.api('PUT', `/pumpings/${id}`, partlyFrozenPumping(TEST_NOW_MS + 2000));
  const response = await ada.api('PUT', `${path}/stop`, { stopped_at_ms: TEST_NOW_MS + 1000 });
  assert.match(await response.text(), /a pumping note/);
  assert.deepEqual(await listTimers(ada), []);
});

test('a timer is refused for a far-future change, and a stop of nothing', async (t) => {
  const { ada, path } = await serverWithTimer(t);
  const new_path = `/pumping-timers/${randomUUID()}`;
  const far_future_ms = TEST_NOW_MS * 2;
  const stop = { stopped_at_ms: TEST_NOW_MS };
  assert.equal((await ada.api('PUT', `${new_path}/stop`, stop)).status, 404);
  for (const late of [{ updated_at_ms: far_future_ms }, { started_at_ms: far_future_ms }]) {
    const refused = await ada.api('PUT', new_path, { ...pumpingTimer(), ...late });
    assert.equal(refused.status, 400);
  }
  const late_stop = { stopped_at_ms: far_future_ms };
  assert.equal((await ada.api('PUT', `${path}/stop`, late_stop)).status, 400);
  assert.equal((await listTimers(ada)).length, 1);
});
