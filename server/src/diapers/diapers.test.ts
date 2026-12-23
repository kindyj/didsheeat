import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test, type TestContext } from 'node:test';

import { diaperListSchema, diaperSchema, type DiaperWrite } from '@didsheeat/shared';

import { addCaregiver, handOver, type TestCaregiver } from '../testing/caregivers.ts';
import { addBaby, TEST_NOW_MS, wetDiaper } from '../testing/entries.ts';
import { startTestServer } from '../testing/test-server.ts';

async function serverWithCaregivers(t: TestContext) {
  const server = await startTestServer();
  t.after(server.stop);
  const ada = addCaregiver(server, 'ada@example.test');
  const bob = addCaregiver(server, 'bob@example.test', ada.household_id);
  return { server, ada, bob, baby_id: await addBaby(ada) };
}

async function listDiapers(
  caregiver: TestCaregiver,
  baby_id: string,
  { from_ms = 0, until_ms = TEST_NOW_MS * 2 } = {},
) {
  const query = `baby_id=${baby_id}&from_ms=${from_ms}&until_ms=${until_ms}`;
  const response = await caregiver.api('GET', `/diapers?${query}`);
  return diaperListSchema.parse(await response.json()).diapers;
}

/** Differs from the first in every field a caregiver can change. */
const editedDiaper = (baby_id: string): DiaperWrite => ({
  baby_id,
  occurred_at_ms: TEST_NOW_MS + 5000,
  utc_offset_mins: 60,
  updated_at_ms: TEST_NOW_MS + 1,
  is_wet: false,
  is_dirty: true,
  note: null,
});

test('a diaper is kept as sent, with who logged it', async (t) => {
  const { ada, bob, baby_id } = await serverWithCaregivers(t);
  const id = randomUUID();

  const response = await ada.api('PUT', `/diapers/${id}`, wetDiaper(baby_id));

  assert.equal(response.status, 200);
  const sent = { ...wetDiaper(baby_id), id, caregiver_id: ada.id, is_deleted: false };
  assert.deepEqual(await response.json(), sent);
  assert.deepEqual(await listDiapers(bob, baby_id), [sent]);
});

test('sending a diaper twice leaves one row, unchanged', async (t) => {
  const { server, ada, bob, baby_id } = await serverWithCaregivers(t);
  const id = randomUUID();
  await ada.api('PUT', `/diapers/${id}`, wetDiaper(baby_id));
  const before = server.database.all('SELECT * FROM diapers');

  for (const caregiver of [ada, bob]) {
    const again = await caregiver.api('PUT', `/diapers/${id}`, wetDiaper(baby_id));
    assert.equal(again.status, 200);
  }

  assert.equal(before.length, 1);
  assert.deepEqual(server.database.all('SELECT * FROM diapers'), before);
});

test('a newer edit replaces all of a diaper but who logged it', async (t) => {
  const { ada, bob, baby_id } = await serverWithCaregivers(t);
  const other_baby_id = await addBaby(ada);
  const id = randomUUID();
  await ada.api('PUT', `/diapers/${id}`, wetDiaper(baby_id));

  await bob.api('PUT', `/diapers/${id}`, editedDiaper(other_baby_id));

  assert.deepEqual(await listDiapers(ada, baby_id), []);
  assert.deepEqual(await listDiapers(ada, other_baby_id), [
    { ...editedDiaper(other_baby_id), id, caregiver_id: ada.id, is_deleted: false },
  ]);
});

test('an older edit does not overwrite a newer one, and is answered with it', async (t) => {
  const { ada, bob, baby_id } = await serverWithCaregivers(t);
  const id = randomUUID();
  const newer = await ada.api('PUT', `/diapers/${id}`, editedDiaper(baby_id));
  const kept = diaperSchema.parse(await newer.json());

  const response = await bob.api('PUT', `/diapers/${id}`, wetDiaper(baby_id));

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), kept);
  assert.deepEqual(await listDiapers(ada, baby_id), [kept]);
});

test('a list holds one baby, from the first instant up to but not including the last', async (t) => {
  const { ada, baby_id } = await serverWithCaregivers(t);
  const ids: string[] = [];
  for (const occurred_at_ms of [40, 10, 30, 20].map((ms) => TEST_NOW_MS + ms)) {
    const id = randomUUID();
    ids.push(id);
    await ada.api('PUT', `/diapers/${id}`, { ...wetDiaper(baby_id), occurred_at_ms });
  }
  await ada.api('PUT', `/diapers/${randomUUID()}`, {
    ...wetDiaper(await addBaby(ada)),
    occurred_at_ms: TEST_NOW_MS + 20,
  });

  const listed = await listDiapers(ada, baby_id, {
    from_ms: TEST_NOW_MS + 10,
    until_ms: TEST_NOW_MS + 30,
  });

  assert.deepEqual(
    listed.map(({ id }) => id),
    [ids[1], ids[3]],
  );
});

test('a diaper is refused for an unknown baby, a bad body or a far-future time', async (t) => {
  const { server, ada, baby_id } = await serverWithCaregivers(t);
  const path = `/diapers/${randomUUID()}`;
  const day_after_next_ms = TEST_NOW_MS + 2 * 24 * 60 * 60 * 1000;
  assert.equal((await ada.api('PUT', path, wetDiaper(randomUUID()))).status, 404);
  assert.equal((await ada.api('PUT', path, { baby_id })).status, 400);
  const late_change = wetDiaper(baby_id, day_after_next_ms);
  assert.equal((await ada.api('PUT', path, late_change)).status, 400);
  const future_diaper = { ...wetDiaper(baby_id), occurred_at_ms: day_after_next_ms };
  assert.equal((await ada.api('PUT', path, future_diaper)).status, 400);
  const unknown_baby = `baby_id=${randomUUID()}&from_ms=0&until_ms=1`;
  assert.equal((await ada.api('GET', `/diapers?${unknown_baby}`)).status, 404);
  assert.equal(server.database.all('SELECT id FROM diapers').length, 0);
});

test('a diaper outlives the account that logged it, with nobody named', async (t) => {
  const { ada, bob, baby_id } = await serverWithCaregivers(t);
  const id = randomUUID();
  await ada.api('PUT', `/diapers/${id}`, wetDiaper(baby_id));

  await handOver(ada, bob);
  assert.equal((await ada.api('DELETE', '/account')).status, 204);

  assert.deepEqual(await listDiapers(bob, baby_id), [
    { ...wetDiaper(baby_id), id, caregiver_id: null, is_deleted: false },
  ]);
});

test('deleting the last account deletes the diapers', async (t) => {
  const { server, ada, bob, baby_id } = await serverWithCaregivers(t);
  await ada.api('PUT', `/diapers/${randomUUID()}`, wetDiaper(baby_id));
  const countRows = () => server.database.all('SELECT id FROM diapers').length;
  await handOver(ada, bob);
  await ada.api('DELETE', '/account');
  assert.equal(countRows(), 1);

  await bob.api('DELETE', '/account');

  assert.equal(countRows(), 0);
});
