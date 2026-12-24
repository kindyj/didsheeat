import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test, type TestContext } from 'node:test';

import { pumpingListSchema, pumpingSchema, type PumpingWrite } from '@didsheeat/shared';

import { addCaregiver, handOver, type TestCaregiver } from '../testing/caregivers.ts';
import { partlyFrozenPumping, pumpingTimer, TEST_NOW_MS } from '../testing/entries.ts';
import { startTestServer } from '../testing/test-server.ts';

async function serverWithCaregivers(t: TestContext) {
  const server = await startTestServer();
  t.after(server.stop);
  const ada = addCaregiver(server, 'ada@example.test');
  const bob = addCaregiver(server, 'bob@example.test', ada.household_id);
  return { server, ada, bob };
}

async function listPumpings(
  caregiver: TestCaregiver,
  { from_ms = 0, until_ms = TEST_NOW_MS * 2 } = {},
) {
  const query = `from_ms=${from_ms}&until_ms=${until_ms}`;
  const response = await caregiver.api('GET', `/pumpings?${query}`);
  return pumpingListSchema.parse(await response.json()).pumpings;
}

/** Differs from the first in every field a caregiver can change. */
const editedPumping = (): PumpingWrite => ({
  occurred_at_ms: TEST_NOW_MS + 5000,
  utc_offset_mins: 60,
  updated_at_ms: TEST_NOW_MS + 1,
  left_volume_ml: null,
  right_volume_ml: 0,
  frozen_volume_ml: null,
  duration_secs: 60,
  note: null,
});

test('a pumping is kept as sent, with who logged it', async (t) => {
  const { ada, bob } = await serverWithCaregivers(t);
  const id = randomUUID();

  const response = await ada.api('PUT', `/pumpings/${id}`, partlyFrozenPumping());

  assert.equal(response.status, 200);
  const sent = { ...partlyFrozenPumping(), id, caregiver_id: ada.id, is_deleted: false };
  assert.deepEqual(await response.json(), sent);
  assert.deepEqual(await listPumpings(bob), [sent]);
});

test('sending a pumping twice leaves one row, unchanged', async (t) => {
  const { server, ada, bob } = await serverWithCaregivers(t);
  const id = randomUUID();
  await ada.api('PUT', `/pumpings/${id}`, partlyFrozenPumping());
  const before = server.database.all('SELECT * FROM pumpings');

  for (const caregiver of [ada, bob]) {
    const again = await caregiver.api('PUT', `/pumpings/${id}`, partlyFrozenPumping());
    assert.equal(again.status, 200);
  }

  assert.equal(before.length, 1);
  assert.deepEqual(server.database.all('SELECT * FROM pumpings'), before);
});

test('a newer edit replaces all of a pumping but who logged it', async (t) => {
  const { ada, bob } = await serverWithCaregivers(t);
  const id = randomUUID();
  await ada.api('PUT', `/pumpings/${id}`, partlyFrozenPumping());

  await bob.api('PUT', `/pumpings/${id}`, editedPumping());

  assert.deepEqual(await listPumpings(ada), [
    { ...editedPumping(), id, caregiver_id: ada.id, is_deleted: false },
  ]);
});

test('an older edit does not overwrite a newer one, and is answered with it', async (t) => {
  const { ada, bob } = await serverWithCaregivers(t);
  const id = randomUUID();
  const newer = await ada.api('PUT', `/pumpings/${id}`, editedPumping());
  const kept = pumpingSchema.parse(await newer.json());

  const response = await bob.api('PUT', `/pumpings/${id}`, partlyFrozenPumping());

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), kept);
  assert.deepEqual(await listPumpings(ada), [kept]);
});

test('a list runs from the first instant up to but not including the last', async (t) => {
  const { ada } = await serverWithCaregivers(t);
  const ids: string[] = [];
  for (const occurred_at_ms of [40, 10, 30, 20].map((ms) => TEST_NOW_MS + ms)) {
    const id = randomUUID();
    ids.push(id);
    await ada.api('PUT', `/pumpings/${id}`, { ...partlyFrozenPumping(), occurred_at_ms });
  }

  const listed = await listPumpings(ada, {
    from_ms: TEST_NOW_MS + 10,
    until_ms: TEST_NOW_MS + 30,
  });

  assert.deepEqual(
    listed.map(({ id }) => id),
    [ids[1], ids[3]],
  );
});

test('a pumping is refused for a bad body or a far-future time', async (t) => {
  const { server, ada } = await serverWithCaregivers(t);
  const path = `/pumpings/${randomUUID()}`;
  const day_after_next_ms = TEST_NOW_MS + 2 * 24 * 60 * 60 * 1000;
  assert.equal((await ada.api('PUT', path, { duration_secs: 60 })).status, 400);
  const late_change = partlyFrozenPumping(day_after_next_ms);
  assert.equal((await ada.api('PUT', path, late_change)).status, 400);
  const future_pumping = { ...partlyFrozenPumping(), occurred_at_ms: day_after_next_ms };
  assert.equal((await ada.api('PUT', path, future_pumping)).status, 400);
  assert.equal((await ada.api('GET', '/pumpings?from_ms=0')).status, 400);
  assert.equal(server.database.all('SELECT id FROM pumpings').length, 0);
});

test('a pumping outlives the account that logged it, with nobody named', async (t) => {
  const { ada, bob } = await serverWithCaregivers(t);
  const id = randomUUID();
  await ada.api('PUT', `/pumpings/${id}`, partlyFrozenPumping());

  await handOver(ada, bob);
  assert.equal((await ada.api('DELETE', '/account')).status, 204);

  assert.deepEqual(await listPumpings(bob), [
    { ...partlyFrozenPumping(), id, caregiver_id: null, is_deleted: false },
  ]);
});

test('deleting the last account deletes the pumpings and timers', async (t) => {
  const { server, ada, bob } = await serverWithCaregivers(t);
  await ada.api('PUT', `/pumpings/${randomUUID()}`, partlyFrozenPumping());
  await ada.api('PUT', `/pumping-timers/${randomUUID()}`, pumpingTimer());
  const countRows = () =>
    ['pumpings', 'pumping_timers'].map(
      (table) => server.database.all(`SELECT id FROM ${table}`).length,
    );
  await handOver(ada, bob);
  await ada.api('DELETE', '/account');
  assert.deepEqual(countRows(), [1, 1]);

  await bob.api('DELETE', '/account');

  assert.deepEqual(countRows(), [0, 0]);
});
