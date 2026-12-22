import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test, type TestContext } from 'node:test';

import { feedingChangesSchema } from '@didsheeat/shared';

import { addCaregiver, type TestCaregiver } from '../testing/caregivers.ts';
import { addBaby, breastFeeding, TEST_NOW_MS } from '../testing/entries.ts';
import { startTestServer } from '../testing/test-server.ts';
import { CHANGES_PER_REPLY } from './feedings.ts';

async function serverWithBaby(t: TestContext) {
  const server = await startTestServer();
  t.after(server.stop);
  const ada = addCaregiver(server, 'ada@example.test');
  return { server, ada, baby_id: await addBaby(ada) };
}

async function readChanges(caregiver: TestCaregiver, since: number) {
  const response = await caregiver.api('GET', `/feedings/changes?since=${since}`);
  return feedingChangesSchema.parse(await response.json());
}

test('a device catches up on what is new, edited and deleted since it last read', async (t) => {
  const { ada, baby_id } = await serverWithBaby(t);
  const [edited_id, deleted_id, untouched_id, new_id] = Array.from({ length: 4 }, () =>
    randomUUID(),
  );
  for (const id of [edited_id, deleted_id, untouched_id]) {
    await ada.api('PUT', `/feedings/${id}`, breastFeeding(baby_id));
  }
  const first = await readChanges(ada, 0);
  assert.equal(first.feedings.length, 3);

  await ada.api('DELETE', `/feedings/${deleted_id}?updated_at_ms=${TEST_NOW_MS + 1}`);
  await ada.api('PUT', `/feedings/${edited_id}`, breastFeeding(baby_id, TEST_NOW_MS + 1));
  // Logged offline long ago, and only now received.
  await ada.api('PUT', `/feedings/${new_id}`, breastFeeding(baby_id, TEST_NOW_MS - 1_000_000));

  const second = await readChanges(ada, first.next_since);
  assert.deepEqual(
    second.feedings.map(({ id, is_deleted }) => ({ id, is_deleted })),
    [
      { id: deleted_id, is_deleted: true },
      { id: edited_id, is_deleted: false },
      { id: new_id, is_deleted: false },
    ],
  );
  assert.deepEqual(await readChanges(ada, second.next_since), {
    feedings: [],
    next_since: second.next_since,
    has_more: false,
  });
});

test('a long history comes in several replies, with nothing missed or repeated', async (t) => {
  const { ada, baby_id } = await serverWithBaby(t);
  const sent_ids = Array.from({ length: CHANGES_PER_REPLY + 1 }, () => randomUUID());
  for (const id of sent_ids) await ada.api('PUT', `/feedings/${id}`, breastFeeding(baby_id));

  const first = await readChanges(ada, 0);
  const second = await readChanges(ada, first.next_since);

  assert.deepEqual([first.has_more, second.has_more], [true, false]);
  assert.deepEqual(
    [...first.feedings, ...second.feedings].map(({ id }) => id),
    sent_ids,
  );
});

test('a catch-up read needs a whole number', async (t) => {
  const { ada } = await serverWithBaby(t);
  assert.equal((await ada.api('GET', '/feedings/changes')).status, 400);
  assert.equal((await ada.api('GET', '/feedings/changes?since=yesterday')).status, 400);
});
