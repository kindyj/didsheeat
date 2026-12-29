import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test, type TestContext } from 'node:test';

import {
  DEFAULT_FORTIFIED_RECIPE,
  feedingSchema,
  fortifiedRecipeSchema,
  type FeedingWrite,
} from '@didsheeat/shared';

import { addCaregiver, handOver, type TestCaregiver } from '../testing/caregivers.ts';
import { addBaby, bottleFeeding, fortifiedRecipe, TEST_NOW_MS } from '../testing/entries.ts';
import { startTestServer } from '../testing/test-server.ts';

const LATER_MS = TEST_NOW_MS + 1000;
const PATH = '/fortified-recipe';

async function startHousehold(t: TestContext) {
  const server = await startTestServer();
  t.after(server.stop);
  const ada = addCaregiver(server, 'ada@example.test');
  const bob = addCaregiver(server, 'bob@example.test', ada.household_id);
  return { server, ada, bob };
}

async function readRecipe(caregiver: TestCaregiver) {
  const response = await caregiver.api('GET', PATH);
  assert.equal(response.status, 200);
  return fortifiedRecipeSchema.parse(await response.json());
}

test('a household has the default until any caregiver sets its own, for all of them', async (t) => {
  const { server, ada, bob } = await startHousehold(t);
  assert.deepEqual(await readRecipe(ada), DEFAULT_FORTIFIED_RECIPE);
  for (const caregiver of [bob, ada]) {
    const response = await caregiver.api('PUT', PATH, fortifiedRecipe());
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), fortifiedRecipe());
  }
  assert.deepEqual(await readRecipe(ada), fortifiedRecipe());
  assert.equal(server.database.all('SELECT * FROM fortified_recipes').length, 1);
});

test('the newest change of the recipe is kept, and is the answer to an older one', async (t) => {
  const { ada, bob } = await startHousehold(t);
  const newer = { milk_volume_ml: 60, formula_scoops: 1, updated_at_ms: LATER_MS };
  await ada.api('PUT', PATH, fortifiedRecipe());
  assert.deepEqual(await (await bob.api('PUT', PATH, newer)).json(), newer);
  for (const updated_at_ms of [LATER_MS - 1, LATER_MS]) {
    const response = await ada.api('PUT', PATH, fortifiedRecipe(updated_at_ms));
    assert.deepEqual(await response.json(), newer);
  }
  assert.deepEqual(await readRecipe(ada), newer);
});

test('a recipe out of bounds or from the far future is refused', async (t) => {
  const { server, ada } = await startHousehold(t);
  for (const wrong of [
    { milk_volume_ml: 0 },
    { milk_volume_ml: 2001 },
    { formula_scoops: 0 },
    { formula_scoops: 21 },
    { updated_at_ms: TEST_NOW_MS * 2 },
  ]) {
    const response = await ada.api('PUT', PATH, { ...fortifiedRecipe(), ...wrong });
    assert.equal(response.status, 400, JSON.stringify(wrong));
  }
  assert.deepEqual(server.database.all('SELECT * FROM fortified_recipes'), []);
});

test('it stays when who set it deletes their account, and goes with the household', async (t) => {
  const { server, ada, bob } = await startHousehold(t);
  await ada.api('PUT', PATH, fortifiedRecipe());
  await handOver(ada, bob);
  assert.equal((await ada.api('DELETE', '/account')).status, 204);
  assert.deepEqual(await readRecipe(bob), fortifiedRecipe());
  assert.equal((await bob.api('DELETE', '/account')).status, 204);
  assert.deepEqual(server.database.all('SELECT * FROM fortified_recipes'), []);
});

/** Saves a feeding under one id, and gives the recipe the server put on it. */
function feedingSaver(caregiver: TestCaregiver, id: string = randomUUID()) {
  return async (feeding: FeedingWrite) => {
    const response = await caregiver.api('PUT', `/feedings/${id}`, feeding);
    assert.equal(response.status, 200);
    const saved = feedingSchema.parse(await response.json());
    return [saved.recipe_milk_volume_ml, saved.recipe_formula_scoops];
  };
}

const plainBottle = (baby_id: string, updated_at_ms = TEST_NOW_MS): FeedingWrite => ({
  ...bottleFeeding(baby_id, updated_at_ms),
  method: 'bottle',
  contents: 'breast_milk',
  volume_ml: 90,
  is_from_freezer: true,
});

test('a fortified bottle keeps the recipe it was made by when the recipe changes', async (t) => {
  const { ada } = await startHousehold(t);
  const baby_id = await addBaby(ada);
  const save = feedingSaver(ada);
  assert.deepEqual(await save(bottleFeeding(baby_id)), [89, 2]);

  await ada.api('PUT', PATH, fortifiedRecipe());

  assert.deepEqual(await save(bottleFeeding(baby_id, LATER_MS)), [89, 2]);
  assert.deepEqual(await feedingSaver(ada)(bottleFeeding(baby_id)), [120, 3]);
});

test('a bottle takes the recipe on when it becomes fortified, and drops it when not', async (t) => {
  const { ada } = await startHousehold(t);
  const baby_id = await addBaby(ada);
  await ada.api('PUT', PATH, fortifiedRecipe());
  const save = feedingSaver(ada);
  assert.deepEqual(await save(plainBottle(baby_id)), [null, null]);
  assert.deepEqual(await save(bottleFeeding(baby_id, LATER_MS)), [120, 3]);
  assert.deepEqual(await save(plainBottle(baby_id, LATER_MS + 1)), [null, null]);
});

test('a fortified bottle saved before there were recipes gets none from an edit', async (t) => {
  const { server, ada } = await startHousehold(t);
  const baby_id = await addBaby(ada);
  const save = feedingSaver(ada);
  await save(bottleFeeding(baby_id));
  server.database.run(
    'UPDATE feedings SET recipe_milk_volume_ml = NULL, recipe_formula_scoops = NULL',
  );
  assert.deepEqual(await save(bottleFeeding(baby_id, LATER_MS)), [null, null]);
});

test("a bottle never has another household's recipe", async (t) => {
  const { server, ada } = await startHousehold(t);
  await ada.api('PUT', PATH, fortifiedRecipe());
  const eve = addCaregiver(server, 'eve@example.test');
  assert.deepEqual(await readRecipe(eve), DEFAULT_FORTIFIED_RECIPE);
  assert.deepEqual(await feedingSaver(eve)(bottleFeeding(await addBaby(eve))), [89, 2]);
});
