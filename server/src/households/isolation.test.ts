import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';

import { addCaregiver, mailedToken, type TestCaregiver } from '../testing/caregivers.ts';
import {
  addBaby,
  bottleFeeding,
  breastFeeding,
  breastTimer,
  feedingSchedule,
  fortifiedRecipe,
  partlyFrozenPumping,
  pumpingTimer,
  TEST_BABY,
  TEST_NOW_MS,
  weighIn,
  wetDiaper,
} from '../testing/entries.ts';
import { householdsWithoutOneOwner, householdTables } from '../testing/schema-walk.ts';
import { startTestServer, type TestServer } from '../testing/test-server.ts';

// One household cannot read or change another's. A feature extends this by adding, for each table,
// a row to SEEDS, and for each route that needs a caregiver, a row to ROUTES.

/** The household under test: two caregivers, and what the seeds recorded in it. */
interface Neighbours {
  server: TestServer;
  ada: TestCaregiver;
  bob: TestCaregiver;
}

/** The ids the seeds give, by the name a path in ROUTES calls them. */
const SEEDED_IDS = {
  baby_id: 'aaaaaaaa-1111-4111-8111-111111111111',
  feeding_id: 'aaaaaaaa-2222-4222-8222-222222222222',
  breast_timer_id: 'aaaaaaaa-3333-4333-8333-333333333333',
  diaper_id: 'aaaaaaaa-4444-4444-8444-444444444444',
  pumping_id: 'aaaaaaaa-5555-4555-8555-555555555555',
  pumping_timer_id: 'aaaaaaaa-6666-4666-8666-666666666666',
  weigh_in_id: 'aaaaaaaa-7777-4777-8777-777777777777',
};
const LATER_MS = TEST_NOW_MS + 1000;

/** Puts at least one row of the neighbours' into a table. */
const SEEDS: Record<string, (neighbours: Neighbours) => Promise<unknown>> = {
  households: async ({ ada }) => ada.household_id,
  caregivers: async ({ bob }) => bob.id,
  sessions: async ({ bob }) => bob.token,
  google_identities: async ({ server, bob }) =>
    server.database.run("INSERT INTO google_identities VALUES ('bobs-google-account', ?)", bob.id),
  password_resets: ({ server, ada }) =>
    server.api('POST', '/password-reset', { body: { email: ada.email } }),
  invitations: ({ ada }) =>
    ada.api('POST', '/household/invitations', { email: 'invited@example.test' }),
  babies: ({ ada }) => addBaby(ada, SEEDED_IDS.baby_id),
  feedings: ({ ada }) =>
    ada.api('PUT', `/feedings/${SEEDED_IDS.feeding_id}`, breastFeeding(SEEDED_IDS.baby_id)),
  breast_timers: ({ ada }) =>
    ada.api('PUT', `/breast-timers/${SEEDED_IDS.breast_timer_id}`, breastTimer(SEEDED_IDS.baby_id)),
  feeding_schedules: ({ ada }) =>
    ada.api('PUT', `/feeding-schedules/${SEEDED_IDS.baby_id}`, feedingSchedule()),
  fortified_recipes: ({ ada }) => ada.api('PUT', '/fortified-recipe', fortifiedRecipe()),
  diapers: ({ ada }) =>
    ada.api('PUT', `/diapers/${SEEDED_IDS.diaper_id}`, wetDiaper(SEEDED_IDS.baby_id)),
  pumpings: ({ ada }) =>
    ada.api('PUT', `/pumpings/${SEEDED_IDS.pumping_id}`, partlyFrozenPumping()),
  pumping_timers: ({ ada }) =>
    ada.api('PUT', `/pumping-timers/${SEEDED_IDS.pumping_timer_id}`, pumpingTimer()),
  weigh_ins: ({ ada }) =>
    ada.api('PUT', `/weigh-ins/${SEEDED_IDS.weigh_in_id}`, weighIn(SEEDED_IDS.baby_id)),
};

interface RouteCase {
  method: string;
  path: string;
  body?: (neighbours: Neighbours) => unknown;
  /** What a caregiver of another household gets: their own household's answer, or a refusal. */
  status: number;
}

const ROUTES: RouteCase[] = [
  { method: 'POST', path: '/sign-out', status: 204 },
  { method: 'DELETE', path: '/account', status: 204 },
  { method: 'GET', path: '/household', status: 200 },
  {
    method: 'PATCH',
    path: '/household',
    body: ({ ada }) => ({ display_units: 'metric', id: ada.household_id }),
    status: 200,
  },
  {
    method: 'POST',
    path: '/household/invitations',
    body: ({ ada }) => ({ email: 'eve-friend@example.test', household_id: ada.household_id }),
    status: 204,
  },
  { method: 'POST', path: '/household/leave', status: 409 },
  { method: 'DELETE', path: '/household/caregivers/:bob_id', status: 404 },
  {
    method: 'PUT',
    path: '/household/owner',
    body: ({ bob }) => ({ caregiver_id: bob.id }),
    status: 404,
  },
  {
    method: 'POST',
    path: '/invitations/accept',
    body: ({ server }) => ({
      token: mailedToken(server, 'invited@example.test'),
      is_household_deletion_confirmed: true,
    }),
    status: 403,
  },
  { method: 'GET', path: '/babies', status: 200 },
  {
    // Eve gets a baby of her own with that id. The neighbours' is not touched.
    method: 'PUT',
    path: '/babies/:baby_id',
    body: () => ({
      name: 'Another Baby',
      date_of_birth: null,
      due_date: null,
      sex: null,
      updated_at_ms: LATER_MS,
    }),
    status: 200,
  },
  { method: 'GET', path: '/babies/changes?since=0', status: 200 },
  { method: 'DELETE', path: `/babies/:baby_id?updated_at_ms=${LATER_MS}`, status: 404 },
  {
    method: 'GET',
    path: '/feedings?baby_id=:baby_id&from_ms=0&until_ms=9000000000000',
    status: 404,
  },
  { method: 'GET', path: '/feedings/changes?since=0', status: 200 },
  {
    method: 'PUT',
    path: '/feedings/:feeding_id',
    body: () => bottleFeeding(SEEDED_IDS.baby_id, LATER_MS),
    status: 404,
  },
  {
    method: 'DELETE',
    path: `/feedings/:feeding_id?updated_at_ms=${LATER_MS}`,
    status: 404,
  },
  { method: 'GET', path: '/breast-timers', status: 200 },
  {
    method: 'PUT',
    path: '/breast-timers/:breast_timer_id',
    body: () => ({ ...breastTimer(SEEDED_IDS.baby_id), side: 'right', updated_at_ms: LATER_MS }),
    status: 404,
  },
  {
    method: 'PUT',
    path: '/breast-timers/:breast_timer_id/stop',
    body: () => ({ stopped_at_ms: LATER_MS }),
    status: 404,
  },
  { method: 'GET', path: '/feeding-schedules', status: 200 },
  {
    method: 'PUT',
    path: '/feeding-schedules/:baby_id',
    body: () => ({ ...feedingSchedule(LATER_MS), volume_ml: 60 }),
    status: 404,
  },
  { method: 'GET', path: '/fortified-recipe', status: 200 },
  {
    // Eve sets that of her own household.
    method: 'PUT',
    path: '/fortified-recipe',
    body: ({ ada }) => ({ ...fortifiedRecipe(LATER_MS), household_id: ada.household_id }),
    status: 200,
  },
  { method: 'GET', path: '/stash', status: 200 },
  {
    method: 'GET',
    path: '/diapers?baby_id=:baby_id&from_ms=0&until_ms=9000000000000',
    status: 404,
  },
  { method: 'GET', path: '/diapers/changes?since=0', status: 200 },
  {
    method: 'PUT',
    path: '/diapers/:diaper_id',
    body: () => wetDiaper(SEEDED_IDS.baby_id, LATER_MS),
    status: 404,
  },
  { method: 'DELETE', path: `/diapers/:diaper_id?updated_at_ms=${LATER_MS}`, status: 404 },
  {
    method: 'GET',
    path: '/weigh-ins?baby_id=:baby_id&from_ms=0&until_ms=9000000000000',
    status: 404,
  },
  { method: 'GET', path: '/weigh-ins/changes?since=0', status: 200 },
  {
    method: 'PUT',
    path: '/weigh-ins/:weigh_in_id',
    body: () => weighIn(SEEDED_IDS.baby_id, LATER_MS),
    status: 404,
  },
  { method: 'DELETE', path: `/weigh-ins/:weigh_in_id?updated_at_ms=${LATER_MS}`, status: 404 },
  { method: 'GET', path: '/pumpings?from_ms=0&until_ms=9000000000000', status: 200 },
  { method: 'GET', path: '/pumpings/changes?since=0', status: 200 },
  {
    // A pumping has no baby to refuse, so Eve gets one of her own with that id, and a timer below.
    method: 'PUT',
    path: '/pumpings/:pumping_id',
    body: () => ({ ...partlyFrozenPumping(LATER_MS), note: null }),
    status: 200,
  },
  { method: 'DELETE', path: `/pumpings/:pumping_id?updated_at_ms=${LATER_MS}`, status: 404 },
  { method: 'GET', path: '/pumping-timers', status: 200 },
  {
    method: 'PUT',
    path: '/pumping-timers/:pumping_timer_id',
    body: () => ({ ...pumpingTimer(), updated_at_ms: LATER_MS }),
    status: 200,
  },
  {
    method: 'PUT',
    path: '/pumping-timers/:pumping_timer_id/stop',
    body: () => ({ stopped_at_ms: LATER_MS }),
    status: 404,
  },
];

/** The notes the seeds wrote. */
const SEEDED_NOTES = ['a breast note', 'a diaper note', 'a pumping note', 'a weigh-in note'];

async function startNeighbours(t: TestContext): Promise<Neighbours> {
  const server = await startTestServer();
  t.after(server.stop);
  const ada = addCaregiver(server, 'ada@example.test');
  const bob = addCaregiver(server, 'bob@example.test', ada.household_id);
  const neighbours = { server, ada, bob };
  for (const seed of Object.values(SEEDS)) await seed(neighbours);
  return neighbours;
}

/** Every row of one household, by table. */
function rowsOf({ database }: TestServer, household_id: string) {
  const ownerColumn = (table: string) => {
    if (table === 'households') return 'id';
    const columns = database.all('SELECT name FROM pragma_table_info(?)', table);
    const names = columns.map(({ name }) => name);
    return names.includes('household_id') ? 'household_id' : 'caregiver_id';
  };
  return Object.fromEntries(
    householdTables(database).map((table) => {
      const column = ownerColumn(table);
      const owner =
        column === 'caregiver_id' ? '(SELECT id FROM caregivers WHERE household_id = ?)' : '(?)';
      return [
        table,
        database.all(`SELECT * FROM ${table} WHERE ${column} IN ${owner}`, household_id),
      ];
    }),
  );
}

test('the neighbours have a row in every table that holds household data', async (t) => {
  const { server, ada } = await startNeighbours(t);
  for (const [table, rows] of Object.entries(rowsOf(server, ada.household_id))) {
    assert.ok(rows.length > 0, `add ${table} to SEEDS`);
  }
});

/** A path from ROUTES with the seeded ids in place of their names. */
function filledPath(path: string, bob: TestCaregiver) {
  const ids = Object.entries({ ...SEEDED_IDS, bob_id: bob.id });
  return ids.reduce((filled, [name, id]) => filled.replace(`:${name}`, id), path);
}

for (const { method, path, body, status } of ROUTES) {
  test(`${method} ${path}: one household cannot read or change another's`, async (t) => {
    const neighbours = await startNeighbours(t);
    const { server, ada, bob } = neighbours;
    const eve = addCaregiver(server, 'eve@example.test');
    const target = filledPath(path, bob);
    const before = rowsOf(server, ada.household_id);

    const unsigned = await server.api(method, target, { body: body?.(neighbours) });
    assert.equal(unsigned.status, 401);
    const response = await eve.api(method, target, body?.(neighbours));

    assert.equal(response.status, status);
    const reply = await response.text();
    // Eve's own answer may name an id she sent.
    const unsent_ids = Object.values(SEEDED_IDS).filter((id) => !target.includes(id));
    const recorded = [TEST_BABY.name, ...SEEDED_NOTES, SEEDED_IDS.feeding_id, ...unsent_ids];
    for (const secret of [ada.household_id, ada.id, ada.email, bob.id, bob.email, ...recorded]) {
      assert.ok(!reply.includes(secret), reply);
    }
    assert.deepEqual(rowsOf(server, ada.household_id), before);
    assert.deepEqual(householdsWithoutOneOwner(server.database), []);
  });
}

for (const { method, path, body } of ROUTES) {
  test(`${method} ${path}: every household has one owner after it`, async (t) => {
    for (const name of ['ada', 'bob'] as const) {
      const neighbours = await startNeighbours(t);
      const { server, bob } = neighbours;
      await neighbours[name].api(method, filledPath(path, bob), body?.(neighbours));
      assert.deepEqual(householdsWithoutOneOwner(server.database), [], name);
    }
  });

  test(`${method} ${path}: the answer says no-store, signed in or out`, async (t) => {
    const neighbours = await startNeighbours(t);
    const { server, ada, bob } = neighbours;
    const target = filledPath(path, bob);

    const unsigned = await server.api(method, target, { body: body?.(neighbours) });
    assert.equal(unsigned.status, 401);
    assert.equal(unsigned.headers.get('cache-control'), 'no-store');

    const signed = await ada.api(method, target, body?.(neighbours));
    assert.notEqual(signed.status, 401);
    assert.equal(signed.headers.get('cache-control'), 'no-store');
  });
}
