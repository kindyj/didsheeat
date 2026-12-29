import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test, type TestContext } from 'node:test';

import { stashSchema, type FeedingWrite } from '@didsheeat/shared';

import { addCaregiver, handOver, type TestCaregiver } from '../testing/caregivers.ts';
import {
  addBaby,
  bottleFeeding,
  breastFeeding,
  fortifiedRecipe,
  partlyFrozenPumping,
  TEST_NOW_MS,
} from '../testing/entries.ts';
import { startTestServer } from '../testing/test-server.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Of nothing frozen and nothing used. */
const EMPTY = { volume_ml: 0, used_volume_ml: 0, has_enough_history: false };

async function startHousehold(t: TestContext) {
  const server = await startTestServer();
  t.after(server.stop);
  const ada = addCaregiver(server, 'ada@example.test');
  const bob = addCaregiver(server, 'bob@example.test', ada.household_id);
  return { server, ada, bob, baby_id: await addBaby(ada), now_ms: server.clock.now().getTime() };
}

async function readStash(caregiver: TestCaregiver) {
  const response = await caregiver.api('GET', '/stash');
  assert.equal(response.status, 200);
  return stashSchema.parse(await response.json());
}

async function put(caregiver: TestCaregiver, path: string, body: unknown) {
  assert.equal((await caregiver.api('PUT', path, body)).status, 200);
}

/** Freezes 100 ml, and gives the pumping's id. */
async function freeze(caregiver: TestCaregiver) {
  const id = randomUUID();
  await put(caregiver, `/pumpings/${id}`, partlyFrozenPumping());
  return id;
}

type Bottle = Partial<Extract<FeedingWrite, { method: 'bottle' }>>;

/** Logs a bottle of 30 ml of breast milk from the freezer unless told otherwise. */
async function giveBottle(caregiver: TestCaregiver, baby_id: string, changed: Bottle = {}) {
  const id = randomUUID();
  await put(caregiver, `/feedings/${id}`, {
    ...bottleFeeding(baby_id),
    contents: 'breast_milk',
    volume_ml: 30,
    ...changed,
  });
  return id;
}

test('what pumpings froze goes in, and what bottles took from the freezer comes out', async (t) => {
  const { ada, bob, baby_id } = await startHousehold(t);
  assert.deepEqual(await readStash(ada), EMPTY);
  await freeze(ada);
  await freeze(bob);
  await put(ada, `/pumpings/${randomUUID()}`, { ...partlyFrozenPumping(), frozen_volume_ml: null });
  await giveBottle(ada, baby_id);
  await giveBottle(ada, await addBaby(ada));
  await giveBottle(ada, baby_id, { is_from_freezer: false });
  await giveBottle(ada, baby_id, { contents: 'formula', is_from_freezer: false } as Bottle);
  await put(ada, `/feedings/${randomUUID()}`, breastFeeding(baby_id));
  assert.deepEqual(await readStash(bob), { ...EMPTY, volume_ml: 140, used_volume_ml: 60 });
});

test('a fortified bottle takes its breast milk, and no volume for the scoops', async (t) => {
  const { ada, baby_id } = await startHousehold(t);
  await freeze(ada);
  await put(ada, '/fortified-recipe', fortifiedRecipe());
  await giveBottle(ada, baby_id, { contents: 'fortified_breast_milk', volume_ml: 60 });
  assert.equal((await readStash(ada)).volume_ml, 40);
});

test('an edit or a deletion of either is followed', async (t) => {
  const { ada, baby_id } = await startHousehold(t);
  const [pumping_id, other_pumping_id] = [await freeze(ada), await freeze(ada)];
  const bottle_id = await giveBottle(ada, baby_id);
  const later_ms = TEST_NOW_MS + 1;
  const less = { ...partlyFrozenPumping(later_ms), frozen_volume_ml: 50 };
  await put(ada, `/pumpings/${pumping_id}`, less);
  assert.equal((await readStash(ada)).volume_ml, 120);
  await ada.api('DELETE', `/feedings/${bottle_id}?updated_at_ms=${later_ms}`);
  assert.deepEqual(await readStash(ada), { ...EMPTY, volume_ml: 150 });
  await ada.api('DELETE', `/pumpings/${other_pumping_id}?updated_at_ms=${later_ms}`);
  assert.equal((await readStash(ada)).volume_ml, 50);
});

test('the use is that of exactly the last 7 days', async (t) => {
  const { ada, baby_id, now_ms } = await startHousehold(t);
  const giveAt = (occurred_at_ms: number, volume_ml: number) =>
    giveBottle(ada, baby_id, { occurred_at_ms, volume_ml });
  await giveAt(now_ms - 7 * DAY_MS, 1);
  await giveAt(now_ms - 7 * DAY_MS + 1, 10);
  await giveAt(now_ms, 100);
  await giveAt(now_ms + 1, 1000);
  const { volume_ml, used_volume_ml } = await readStash(ada);
  assert.equal(used_volume_ml, 110);
  assert.equal(volume_ml, -1111);
});

test('there is enough history once the first bottle from the freezer was 7 days ago', async (t) => {
  const { ada, baby_id, now_ms } = await startHousehold(t);
  const occurred_at_ms = now_ms - 7 * DAY_MS;
  await giveBottle(ada, baby_id, { occurred_at_ms, is_from_freezer: false });
  await giveBottle(ada, baby_id, { occurred_at_ms: occurred_at_ms + 1 });
  assert.equal((await readStash(ada)).has_enough_history, false);
  await giveBottle(ada, baby_id, { occurred_at_ms });
  assert.equal((await readStash(ada)).has_enough_history, true);
});

test("a stash holds nothing of another household's, going in or coming out", async (t) => {
  const { server, ada, baby_id } = await startHousehold(t);
  await freeze(ada);
  await giveBottle(ada, baby_id);
  const before = await readStash(ada);
  const eve = addCaregiver(server, 'eve@example.test');
  assert.deepEqual(await readStash(eve), EMPTY);
  await freeze(eve);
  await giveBottle(eve, await addBaby(eve), { volume_ml: 90 });
  assert.equal((await readStash(eve)).volume_ml, 10);
  assert.deepEqual(await readStash(ada), before);
});

test('the stash stays when who logged it deletes their account', async (t) => {
  const { ada, bob, baby_id } = await startHousehold(t);
  await freeze(ada);
  await giveBottle(ada, baby_id);
  const before = await readStash(ada);
  await handOver(ada, bob);
  assert.equal((await ada.api('DELETE', '/account')).status, 204);
  assert.deepEqual(await readStash(bob), before);
});

test('deleting a baby erases its bottles, so what they took is in the stash again', async (t) => {
  const { ada, baby_id } = await startHousehold(t);
  await freeze(ada);
  await giveBottle(ada, baby_id);
  const deletion = `/babies/${baby_id}?updated_at_ms=${TEST_NOW_MS + 1}`;
  assert.equal((await ada.api('DELETE', deletion)).status, 200);
  assert.deepEqual(await readStash(ada), { ...EMPTY, volume_ml: 100 });
});
