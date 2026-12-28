import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test, type TestContext } from 'node:test';

import { babyListSchema } from '@didsheeat/shared';

import { addCaregiver, type TestCaregiver } from '../testing/caregivers.ts';
import { addBaby, TEST_BABY, TEST_NOW_MS } from '../testing/entries.ts';
import { startTestServer } from '../testing/test-server.ts';

async function serverWithAda(t: TestContext) {
  const server = await startTestServer();
  t.after(server.stop);
  return { server, ada: addCaregiver(server, 'ada@example.test') };
}

async function listBabies(caregiver: TestCaregiver) {
  return babyListSchema.parse(await (await caregiver.api('GET', '/babies')).json()).babies;
}

test('every caregiver sees the household babies, the first added first', async (t) => {
  const { server, ada } = await serverWithAda(t);
  const bob = addCaregiver(server, 'bob@example.test', ada.household_id);
  const first_id = await addBaby(ada);
  server.clock.advance(1);
  const second_id = await addBaby(bob);

  for (const caregiver of [ada, bob]) {
    assert.deepEqual(await listBabies(caregiver), [
      { id: first_id, is_deleted: false, ...TEST_BABY },
      { id: second_id, is_deleted: false, ...TEST_BABY },
    ]);
  }
});

test('sending a baby twice, or with its id in capitals, leaves one', async (t) => {
  const { ada } = await serverWithAda(t);
  const id = await addBaby(ada);
  await addBaby(ada, id);
  await addBaby(ada, id.toUpperCase());
  assert.equal((await listBabies(ada)).length, 1);
});

test('the newer of two changes to a baby is kept, whichever arrives last', async (t) => {
  const { ada } = await serverWithAda(t);
  const id = await addBaby(ada);
  const renamed = {
    name: 'Renamed Baby',
    date_of_birth: null,
    due_date: '2026-02-20',
    sex: 'male',
    updated_at_ms: TEST_NOW_MS + 2,
  };

  await ada.api('PUT', `/babies/${id}`, renamed);
  const late = await ada.api('PUT', `/babies/${id}`, {
    ...TEST_BABY,
    updated_at_ms: TEST_NOW_MS + 1,
  });

  assert.deepEqual(await late.json(), { id, is_deleted: false, ...renamed });
  assert.deepEqual(await listBabies(ada), [{ id, is_deleted: false, ...renamed }]);
});

test('another change to a baby in the same millisecond changes nothing', async (t) => {
  const { ada } = await serverWithAda(t);
  const id = await addBaby(ada);
  const response = await ada.api('PUT', `/babies/${id}`, { ...TEST_BABY, name: 'Renamed Baby' });
  assert.deepEqual(await response.json(), { id, is_deleted: false, ...TEST_BABY });
  assert.deepEqual(await listBabies(ada), [{ id, is_deleted: false, ...TEST_BABY }]);
});

test('a baby is refused with a bad id, a bad body, or a change from the far future', async (t) => {
  const { ada } = await serverWithAda(t);
  const day_after_next_ms = TEST_NOW_MS + 2 * 24 * 60 * 60 * 1000;
  const refused = [
    await ada.api('PUT', '/babies/1', TEST_BABY),
    await ada.api('PUT', `/babies/${randomUUID()}`, { ...TEST_BABY, name: '' }),
    await ada.api('PUT', `/babies/${randomUUID()}`, {
      ...TEST_BABY,
      updated_at_ms: day_after_next_ms,
    }),
  ];
  assert.deepEqual(
    refused.map(({ status }) => status),
    [400, 400, 400],
  );
  assert.deepEqual(await listBabies(ada), []);
});
