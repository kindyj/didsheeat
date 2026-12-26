import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test, type TestContext } from 'node:test';

import {
  babyChangesSchema,
  diaperChangesSchema,
  feedingChangesSchema,
  weighInChangesSchema,
} from '@didsheeat/shared';

import { addCaregiver, type TestCaregiver } from '../testing/caregivers.ts';
import {
  addBaby,
  breastFeeding,
  TEST_BABY,
  TEST_NOW_MS,
  weighIn,
  wetDiaper,
} from '../testing/entries.ts';
import { startTestServer } from '../testing/test-server.ts';

const LATER_MS = TEST_NOW_MS + 1000;

async function serverWithCaregivers(t: TestContext) {
  const server = await startTestServer();
  t.after(server.stop);
  const ada = addCaregiver(server, 'ada@example.test');
  return { server, ada, bob: addCaregiver(server, 'bob@example.test', ada.household_id) };
}

async function read(caregiver: TestCaregiver, path: string, since: number): Promise<unknown> {
  return (await caregiver.api('GET', `/${path}/changes?since=${since}`)).json();
}

const readBabies = async (caregiver: TestCaregiver, since: number) =>
  babyChangesSchema.parse(await read(caregiver, 'babies', since));

async function deleteBaby(owner: TestCaregiver, baby_id: string) {
  const response = await owner.api('DELETE', `/babies/${baby_id}?updated_at_ms=${LATER_MS}`);
  assert.equal(response.status, 200);
}

test('a device catches up on the babies added, renamed and deleted since it last read', async (t) => {
  const { ada, bob } = await serverWithCaregivers(t);
  const [renamed_id, deleted_id, untouched_id] = [
    await addBaby(ada),
    await addBaby(ada),
    await addBaby(ada),
  ];
  const first = await readBabies(bob, 0);
  assert.deepEqual(
    first.babies.map(({ id }) => id),
    [renamed_id, deleted_id, untouched_id],
  );

  await deleteBaby(ada, deleted_id);
  const renamed = { ...TEST_BABY, name: 'Renamed Baby', updated_at_ms: LATER_MS };
  await ada.api('PUT', `/babies/${renamed_id}`, renamed);
  const new_id = await addBaby(ada);

  const second = await readBabies(bob, first.next_since);
  assert.deepEqual(second.babies, [
    { id: deleted_id, is_deleted: true, updated_at_ms: LATER_MS },
    { id: renamed_id, is_deleted: false, ...renamed },
    { id: new_id, is_deleted: false, ...TEST_BABY },
  ]);
  const nothing_new = { babies: [], next_since: second.next_since, has_more: false };
  assert.deepEqual(await readBabies(bob, second.next_since), nothing_new);
});

test('a deleted baby is no longer among the babies of any caregiver', async (t) => {
  const { ada, bob } = await serverWithCaregivers(t);
  const [baby_id, twin_id] = [await addBaby(ada), await addBaby(ada)];
  await deleteBaby(ada, baby_id);
  for (const caregiver of [ada, bob]) {
    const listed = await (await caregiver.api('GET', '/babies')).json();
    assert.deepEqual(listed, { babies: [{ id: twin_id, is_deleted: false, ...TEST_BABY }] });
  }
});

/** Each kind of entry about a baby, with the changes its route gives. */
const KINDS = [
  {
    path: 'feedings',
    write: breastFeeding,
    parse: (reply: unknown) => {
      const { feedings, ...rest } = feedingChangesSchema.parse(reply);
      return { entries: feedings, ...rest };
    },
  },
  {
    path: 'diapers',
    write: wetDiaper,
    parse: (reply: unknown) => {
      const { diapers, ...rest } = diaperChangesSchema.parse(reply);
      return { entries: diapers, ...rest };
    },
  },
  {
    path: 'weigh-ins',
    write: weighIn,
    parse: (reply: unknown) => {
      const { weigh_ins, ...rest } = weighInChangesSchema.parse(reply);
      return { entries: weigh_ins, ...rest };
    },
  },
];

for (const { path, write, parse } of KINDS) {
  test(`a device catches up on the ${path} of a deleted baby, and on those after it`, async (t) => {
    const { ada, bob } = await serverWithCaregivers(t);
    const [baby_id, twin_id] = [await addBaby(ada), await addBaby(ada)];
    const log = async (about_id: string) => {
      const id = randomUUID();
      assert.equal((await ada.api('PUT', `/${path}/${id}`, write(about_id))).status, 200);
      return id;
    };
    const deleted_before_id = await log(baby_id);
    await ada.api('DELETE', `/${path}/${deleted_before_id}?updated_at_ms=${LATER_MS}`);
    const deleted_ids = [await log(baby_id)];
    await log(twin_id);
    // The highest number is the deleted baby's own.
    deleted_ids.push(await log(baby_id), await log(baby_id));
    const first = parse(await read(bob, path, 0));

    await deleteBaby(ada, baby_id);
    const second = parse(await read(bob, path, first.next_since));
    assert.deepEqual(
      second.entries,
      deleted_ids.map((id) => ({ id, baby_id, is_deleted: true, updated_at_ms: LATER_MS })),
    );
    assert.equal(second.next_since, first.next_since + deleted_ids.length);

    const new_id = await log(twin_id);
    const third = parse(await read(bob, path, second.next_since));
    assert.deepEqual(
      third.entries.map(({ id }) => id),
      [new_id],
    );
  });
}

test('the next change to a baby is numbered after its deletion', async (t) => {
  const { ada, bob } = await serverWithCaregivers(t);
  await deleteBaby(ada, await addBaby(ada));
  const { next_since } = await readBabies(bob, 0);
  const new_id = await addBaby(ada);
  const { babies } = await readBabies(bob, next_since);
  assert.deepEqual(
    babies.map(({ id }) => id),
    [new_id],
  );
});

test('a catch-up read of babies needs a whole number', async (t) => {
  const { ada } = await serverWithCaregivers(t);
  assert.equal((await ada.api('GET', '/babies/changes')).status, 400);
  assert.equal((await ada.api('GET', '/babies/changes?since=yesterday')).status, 400);
});

test('a long list of babies comes in several replies, with nothing missed or repeated', async (t) => {
  const { ada, bob } = await serverWithCaregivers(t);
  // One more than a reply holds.
  const sent_ids = Array.from({ length: 501 }, () => randomUUID());
  for (const id of sent_ids) await addBaby(ada, id);

  const first = await readBabies(bob, 0);
  const second = await readBabies(bob, first.next_since);

  assert.deepEqual([first.has_more, second.has_more], [true, false]);
  assert.deepEqual(
    [...first.babies, ...second.babies].map(({ id }) => id),
    sent_ids,
  );
});
