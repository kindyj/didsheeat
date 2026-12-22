import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addCaregiver, mailedToken, type TestCaregiver } from '../testing/caregivers.ts';
import { householdTables } from '../testing/schema-walk.ts';
import { startTestServer, type TestServer } from '../testing/test-server.ts';

// One household cannot read or change another's. A feature extends this by adding, for each table,
// a row to SEEDS, and for each route that needs a caregiver, a row to ROUTES.

/** The household under test: two caregivers, and what the seeds recorded in it. */
interface Neighbours {
  server: TestServer;
  ada: TestCaregiver;
  bob: TestCaregiver;
}

/** Puts at least one row of the neighbours' into a table. */
const SEEDS: Record<string, (neighbours: Neighbours) => Promise<unknown>> = {
  households: async ({ ada }) => ada.household_id,
  caregivers: async ({ bob }) => bob.id,
  sessions: async ({ bob }) => bob.token,
  password_resets: ({ server, ada }) =>
    server.api('POST', '/password-reset', { body: { email: ada.email } }),
  invitations: ({ ada }) =>
    ada.api('POST', '/household/invitations', { email: 'invited@example.test' }),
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
    method: 'POST',
    path: '/invitations/accept',
    body: ({ server }) => ({
      token: mailedToken(server, 'invited@example.test'),
      is_household_deletion_confirmed: true,
    }),
    status: 403,
  },
];

async function startNeighbours(): Promise<Neighbours> {
  const server = await startTestServer();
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
  const { server, ada } = await startNeighbours();
  t.after(server.stop);
  for (const [table, rows] of Object.entries(rowsOf(server, ada.household_id))) {
    assert.ok(rows.length > 0, `add ${table} to SEEDS`);
  }
});

for (const { method, path, body, status } of ROUTES) {
  test(`${method} ${path}: one household cannot read or change another's`, async (t) => {
    const neighbours = await startNeighbours();
    const { server, ada, bob } = neighbours;
    t.after(server.stop);
    const eve = addCaregiver(server, 'eve@example.test');
    const target = path.replace(':bob_id', bob.id);
    const before = rowsOf(server, ada.household_id);

    const unsigned = await server.api(method, target, { body: body?.(neighbours) });
    assert.equal(unsigned.status, 401);
    const response = await eve.api(method, target, body?.(neighbours));

    assert.equal(response.status, status);
    const reply = await response.text();
    for (const secret of [ada.household_id, ada.id, ada.email, bob.id, bob.email]) {
      assert.ok(!reply.includes(secret), reply);
    }
    assert.deepEqual(rowsOf(server, ada.household_id), before);
  });
}
