import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test, type TestContext } from 'node:test';

import { weighInListSchema, weighInSchema, type WeighInWrite } from '@didsheeat/shared';

import { addCaregiver, handOver, type TestCaregiver } from '../testing/caregivers.ts';
import { addBaby, TEST_NOW_MS, weighIn } from '../testing/entries.ts';
import { startTestServer } from '../testing/test-server.ts';

async function serverWithCaregivers(t: TestContext) {
  const server = await startTestServer();
  t.after(server.stop);
  const ada = addCaregiver(server, 'ada@example.test');
  const bob = addCaregiver(server, 'bob@example.test', ada.household_id);
  return { server, ada, bob, baby_id: await addBaby(ada) };
}

async function listWeighIns(
  caregiver: TestCaregiver,
  baby_id: string,
  { from_ms = 0, until_ms = TEST_NOW_MS * 2 } = {},
) {
  const query = `baby_id=${baby_id}&from_ms=${from_ms}&until_ms=${until_ms}`;
  const response = await caregiver.api('GET', `/weigh-ins?${query}`);
  return weighInListSchema.parse(await response.json()).weigh_ins;
}

/** What `weighIn` comes to for the test baby, a girl weighed on the day she was born. */
const WEIGHT_PERCENTILE = 97.4;

/** Differs from the first in every field a caregiver can change. */
const editedWeighIn = (baby_id: string): WeighInWrite => ({
  baby_id,
  occurred_at_ms: TEST_NOW_MS + 5000,
  utc_offset_mins: 60,
  updated_at_ms: TEST_NOW_MS + 1,
  weight_grams: 4300,
  is_clothed: false,
  note: null,
});

test('a weigh-in is kept as sent, with who logged it', async (t) => {
  const { ada, bob, baby_id } = await serverWithCaregivers(t);
  const id = randomUUID();

  const response = await ada.api('PUT', `/weigh-ins/${id}`, weighIn(baby_id));

  assert.equal(response.status, 200);
  const sent = {
    ...weighIn(baby_id),
    id,
    caregiver_id: ada.id,
    is_deleted: false,
    weight_percentile: WEIGHT_PERCENTILE,
    is_age_corrected: false,
  };
  assert.deepEqual(await response.json(), sent);
  assert.deepEqual(await listWeighIns(bob, baby_id), [sent]);
});

test('a weigh-in keeps that nobody said whether the baby was clothed', async (t) => {
  const { ada, baby_id } = await serverWithCaregivers(t);
  const unsaid = { ...weighIn(baby_id), is_clothed: null };
  await ada.api('PUT', `/weigh-ins/${randomUUID()}`, unsaid);
  const [kept] = await listWeighIns(ada, baby_id);
  assert.equal(kept?.is_clothed, null);
});

test('sending a weigh-in twice leaves one row, unchanged', async (t) => {
  const { server, ada, bob, baby_id } = await serverWithCaregivers(t);
  const id = randomUUID();
  await ada.api('PUT', `/weigh-ins/${id}`, weighIn(baby_id));
  const before = server.database.all('SELECT * FROM weigh_ins');

  for (const caregiver of [ada, bob]) {
    const again = await caregiver.api('PUT', `/weigh-ins/${id}`, weighIn(baby_id));
    assert.equal(again.status, 200);
  }

  assert.equal(before.length, 1);
  assert.deepEqual(server.database.all('SELECT * FROM weigh_ins'), before);
});

test('a newer edit replaces all of a weigh-in but who logged it', async (t) => {
  const { ada, bob, baby_id } = await serverWithCaregivers(t);
  const other_baby_id = await addBaby(ada);
  const id = randomUUID();
  await ada.api('PUT', `/weigh-ins/${id}`, weighIn(baby_id));

  await bob.api('PUT', `/weigh-ins/${id}`, editedWeighIn(other_baby_id));

  assert.deepEqual(await listWeighIns(ada, baby_id), []);
  assert.deepEqual(await listWeighIns(ada, other_baby_id), [
    {
      ...editedWeighIn(other_baby_id),
      id,
      caregiver_id: ada.id,
      is_deleted: false,
      weight_percentile: 98.4,
      is_age_corrected: false,
    },
  ]);
});

test('an older edit does not overwrite a newer one, and is answered with it', async (t) => {
  const { ada, bob, baby_id } = await serverWithCaregivers(t);
  const id = randomUUID();
  const newer = await ada.api('PUT', `/weigh-ins/${id}`, editedWeighIn(baby_id));
  const kept = weighInSchema.parse(await newer.json());

  const response = await bob.api('PUT', `/weigh-ins/${id}`, weighIn(baby_id));

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), kept);
  assert.deepEqual(await listWeighIns(ada, baby_id), [kept]);
});

test('a list holds one baby, from the first instant up to but not including the last', async (t) => {
  const { ada, baby_id } = await serverWithCaregivers(t);
  const ids: string[] = [];
  for (const occurred_at_ms of [40, 10, 30, 20].map((ms) => TEST_NOW_MS + ms)) {
    const id = randomUUID();
    ids.push(id);
    await ada.api('PUT', `/weigh-ins/${id}`, { ...weighIn(baby_id), occurred_at_ms });
  }
  await ada.api('PUT', `/weigh-ins/${randomUUID()}`, {
    ...weighIn(await addBaby(ada)),
    occurred_at_ms: TEST_NOW_MS + 20,
  });

  const listed = await listWeighIns(ada, baby_id, {
    from_ms: TEST_NOW_MS + 10,
    until_ms: TEST_NOW_MS + 30,
  });

  assert.deepEqual(
    listed.map(({ id }) => id),
    [ids[1], ids[3]],
  );
});

test('a weigh-in is refused for an unknown baby, a bad body or a far-future time', async (t) => {
  const { server, ada, baby_id } = await serverWithCaregivers(t);
  const path = `/weigh-ins/${randomUUID()}`;
  const day_after_next_ms = TEST_NOW_MS + 2 * 24 * 60 * 60 * 1000;
  assert.equal((await ada.api('PUT', path, weighIn(randomUUID()))).status, 404);
  assert.equal((await ada.api('PUT', path, { baby_id })).status, 400);
  const late_change = weighIn(baby_id, day_after_next_ms);
  assert.equal((await ada.api('PUT', path, late_change)).status, 400);
  const future_weigh_in = { ...weighIn(baby_id), occurred_at_ms: day_after_next_ms };
  assert.equal((await ada.api('PUT', path, future_weigh_in)).status, 400);
  const unknown_baby = `baby_id=${randomUUID()}&from_ms=0&until_ms=1`;
  assert.equal((await ada.api('GET', `/weigh-ins?${unknown_baby}`)).status, 404);
  assert.equal(server.database.all('SELECT id FROM weigh_ins').length, 0);
});

test('a weigh-in outlives the account that logged it, with nobody named', async (t) => {
  const { ada, bob, baby_id } = await serverWithCaregivers(t);
  const id = randomUUID();
  await ada.api('PUT', `/weigh-ins/${id}`, weighIn(baby_id));

  await handOver(ada, bob);
  assert.equal((await ada.api('DELETE', '/account')).status, 204);

  assert.deepEqual(await listWeighIns(bob, baby_id), [
    {
      ...weighIn(baby_id),
      id,
      caregiver_id: null,
      is_deleted: false,
      weight_percentile: WEIGHT_PERCENTILE,
      is_age_corrected: false,
    },
  ]);
});

test('deleting the last account deletes the weigh-ins', async (t) => {
  const { server, ada, bob, baby_id } = await serverWithCaregivers(t);
  await ada.api('PUT', `/weigh-ins/${randomUUID()}`, weighIn(baby_id));
  const countRows = () => server.database.all('SELECT id FROM weigh_ins').length;
  await handOver(ada, bob);
  await ada.api('DELETE', '/account');
  assert.equal(countRows(), 1);

  await bob.api('DELETE', '/account');

  assert.equal(countRows(), 0);
});
