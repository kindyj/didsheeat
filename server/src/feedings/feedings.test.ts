import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test, type TestContext } from 'node:test';

import { DEFAULT_FORTIFIED_RECIPE, feedingListSchema, type FeedingWrite } from '@didsheeat/shared';

import { addCaregiver, handOver, type TestCaregiver } from '../testing/caregivers.ts';
import {
  addBaby,
  bottleFeeding,
  breastFeeding,
  breastTimer,
  TEST_NOW_MS,
} from '../testing/entries.ts';
import { startTestServer } from '../testing/test-server.ts';

async function serverWithBaby(t: TestContext) {
  const server = await startTestServer();
  t.after(server.stop);
  const ada = addCaregiver(server, 'ada@example.test');
  const bob = addCaregiver(server, 'bob@example.test', ada.household_id);
  return { server, ada, bob, baby_id: await addBaby(ada) };
}

async function listFeedings(
  caregiver: TestCaregiver,
  baby_id: string,
  { from_ms = 0, until_ms = TEST_NOW_MS * 2 } = {},
) {
  const query = `baby_id=${baby_id}&from_ms=${from_ms}&until_ms=${until_ms}`;
  const response = await caregiver.api('GET', `/feedings?${query}`);
  return feedingListSchema.parse(await response.json()).feedings;
}

const KINDS: Record<string, (baby_id: string) => FeedingWrite> = {
  'a breast feeding': breastFeeding,
  'a fortified bottle from the freezer': bottleFeeding,
  'a bottle of formula': (baby_id) => ({
    ...breastFeeding(baby_id),
    note: null,
    method: 'bottle',
    contents: 'formula',
    volume_ml: 60,
    is_from_freezer: false,
  }),
};
for (const [name, write] of Object.entries(KINDS)) {
  const is_fortified = name.includes('fortified');
  const recipe = {
    recipe_milk_volume_ml: is_fortified ? DEFAULT_FORTIFIED_RECIPE.milk_volume_ml : null,
    recipe_formula_scoops: is_fortified ? DEFAULT_FORTIFIED_RECIPE.formula_scoops : null,
  };
  test(`${name} is kept as sent, with who logged it and any recipe`, async (t) => {
    const { ada, bob, baby_id } = await serverWithBaby(t);
    const id = randomUUID();

    const response = await ada.api('PUT', `/feedings/${id}`, write(baby_id));

    assert.equal(response.status, 200);
    const reply = await response.json();
    const [listed] = await listFeedings(bob, baby_id);
    assert.deepEqual(listed, reply);
    const [sent] = feedingListSchema.parse({
      feedings: [{ ...write(baby_id), ...recipe, id, caregiver_id: ada.id, is_deleted: false }],
    }).feedings;
    assert.deepEqual(listed, sent);
  });
}

test('sending a feeding twice leaves one row, unchanged', async (t) => {
  const { server, ada, bob, baby_id } = await serverWithBaby(t);
  const id = randomUUID();
  await ada.api('PUT', `/feedings/${id}`, breastFeeding(baby_id));
  const before = server.database.all('SELECT * FROM feedings');

  for (const caregiver of [ada, bob]) {
    const again = await caregiver.api('PUT', `/feedings/${id}`, breastFeeding(baby_id));
    assert.equal(again.status, 200);
  }

  assert.equal(before.length, 1);
  assert.deepEqual(server.database.all('SELECT * FROM feedings'), before);
});

test('a newer edit replaces all of a feeding but who logged it', async (t) => {
  const { ada, bob, baby_id } = await serverWithBaby(t);
  const other_baby_id = await addBaby(ada);
  const id = randomUUID();
  await ada.api('PUT', `/feedings/${id}`, breastFeeding(baby_id));

  await bob.api('PUT', `/feedings/${id}`, bottleFeeding(other_baby_id, TEST_NOW_MS + 1));

  assert.deepEqual(await listFeedings(ada, baby_id), []);
  const [edited] = await listFeedings(ada, other_baby_id);
  assert.equal(edited?.method, 'bottle');
  assert.equal(edited?.caregiver_id, ada.id);
});

test('an older edit does not overwrite a newer one, and is answered with it', async (t) => {
  const { ada, bob, baby_id } = await serverWithBaby(t);
  const id = randomUUID();
  await ada.api('PUT', `/feedings/${id}`, bottleFeeding(baby_id, TEST_NOW_MS + 1));
  const [newer] = await listFeedings(ada, baby_id);

  const response = await bob.api('PUT', `/feedings/${id}`, breastFeeding(baby_id));

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), newer);
  assert.deepEqual(await listFeedings(ada, baby_id), [newer]);
});

test('a list holds one baby, from the first instant up to but not including the last', async (t) => {
  const { ada, baby_id } = await serverWithBaby(t);
  const other_baby_id = await addBaby(ada);
  const ids: string[] = [];
  for (const occurred_at_ms of [40, 10, 30, 20].map((ms) => TEST_NOW_MS + ms)) {
    const id = randomUUID();
    ids.push(id);
    await ada.api('PUT', `/feedings/${id}`, { ...breastFeeding(baby_id), occurred_at_ms });
  }
  await ada.api('PUT', `/feedings/${randomUUID()}`, {
    ...breastFeeding(other_baby_id),
    occurred_at_ms: TEST_NOW_MS + 20,
  });

  const listed = await listFeedings(ada, baby_id, {
    from_ms: TEST_NOW_MS + 10,
    until_ms: TEST_NOW_MS + 30,
  });

  assert.deepEqual(
    listed.map(({ id }) => id),
    [ids[1], ids[3]],
  );
});

test('a feeding is refused for an unknown baby, a bad body or a far-future time', async (t) => {
  const { server, ada, baby_id } = await serverWithBaby(t);
  const path = `/feedings/${randomUUID()}`;
  const day_after_next_ms = TEST_NOW_MS + 2 * 24 * 60 * 60 * 1000;
  assert.equal((await ada.api('PUT', path, breastFeeding(randomUUID()))).status, 404);
  assert.equal((await ada.api('PUT', path, { baby_id })).status, 400);
  assert.equal((await ada.api('PUT', path, breastFeeding(baby_id, day_after_next_ms))).status, 400);
  const future_feeding = { ...breastFeeding(baby_id), occurred_at_ms: day_after_next_ms };
  assert.equal((await ada.api('PUT', path, future_feeding)).status, 400);
  assert.equal(
    (await ada.api('GET', `/feedings?baby_id=${randomUUID()}&from_ms=0&until_ms=1`)).status,
    404,
  );
  assert.equal(server.database.all('SELECT id FROM feedings').length, 0);
});

test("another household's use of the same feeding id leaves both feedings alone", async (t) => {
  const { server, ada, baby_id } = await serverWithBaby(t);
  const eve = addCaregiver(server, 'eve@example.test');
  const eve_baby_id = await addBaby(eve);
  const id = randomUUID();
  await ada.api('PUT', `/feedings/${id}`, breastFeeding(baby_id));
  const before = await listFeedings(ada, baby_id);

  await eve.api('PUT', `/feedings/${id}`, bottleFeeding(eve_baby_id, TEST_NOW_MS + 5));
  await eve.api('DELETE', `/feedings/${id}?updated_at_ms=${TEST_NOW_MS + 6}`);

  assert.deepEqual(await listFeedings(ada, baby_id), before);
  assert.deepEqual(await listFeedings(eve, eve_baby_id), []);
});

test('entries outlive the account that logged them, with nobody named', async (t) => {
  const { ada, bob, baby_id } = await serverWithBaby(t);
  const id = randomUUID();
  await ada.api('PUT', `/feedings/${id}`, breastFeeding(baby_id));

  await handOver(ada, bob);
  assert.equal((await ada.api('DELETE', '/account')).status, 204);

  const [kept] = await listFeedings(bob, baby_id);
  assert.equal(kept?.id, id);
  assert.equal(kept?.caregiver_id, null);
  assert.equal(kept?.note, 'a breast note');
});

test('deleting the last account deletes the babies, feedings and timers', async (t) => {
  const { server, ada, bob, baby_id } = await serverWithBaby(t);
  await ada.api('PUT', `/feedings/${randomUUID()}`, breastFeeding(baby_id));
  await ada.api('PUT', `/breast-timers/${randomUUID()}`, breastTimer(baby_id));
  await handOver(ada, bob);
  await ada.api('DELETE', '/account');
  for (const table of ['babies', 'feedings', 'breast_timers']) {
    assert.equal(server.database.all(`SELECT id FROM ${table}`).length, 1, table);
  }

  await bob.api('DELETE', '/account');

  for (const table of ['babies', 'feedings', 'breast_timers']) {
    assert.equal(server.database.all(`SELECT id FROM ${table}`).length, 0, table);
  }
});
