import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';

import { householdSchema } from '@didsheeat/shared';

import { addCaregiver, handOver } from '../testing/caregivers.ts';
import { householdsWithoutOneOwner } from '../testing/schema-walk.ts';
import { startTestServer, type TestServer } from '../testing/test-server.ts';

async function serverFor(t: TestContext) {
  const server = await startTestServer();
  t.after(server.stop);
  return server;
}

function countRows({ database }: TestServer, table: string) {
  return database.all(`SELECT * FROM ${table}`).length;
}

test('deleting the account of the last caregiver deletes the household', async (t) => {
  const server = await serverFor(t);
  const ada = addCaregiver(server, 'ada@example.test');
  await ada.api('POST', '/household/invitations', { email: 'bob@example.test' });
  await server.api('POST', '/password-reset', { body: { email: ada.email } });

  assert.equal((await ada.api('DELETE', '/account')).status, 204);

  for (const table of ['caregivers', 'households', 'sessions', 'invitations', 'password_resets']) {
    assert.equal(countRows(server, table), 0, table);
  }
  assert.equal((await ada.api('GET', '/household')).status, 401);
});

test('deleting one of two accounts keeps the household for the other', async (t) => {
  const server = await serverFor(t);
  const ada = addCaregiver(server, 'ada@example.test');
  const bob = addCaregiver(server, 'bob@example.test', ada.household_id);
  await handOver(ada, bob);

  assert.equal((await ada.api('DELETE', '/account')).status, 204);

  const household = householdSchema.parse(await (await bob.api('GET', '/household')).json());
  assert.equal(household.id, ada.household_id);
  assert.equal(household.caregivers.length, 1);
});

test('an owner deletes their account only after handing the household over', async (t) => {
  const server = await serverFor(t);
  const ada = addCaregiver(server, 'ada@example.test');
  const bob = addCaregiver(server, 'bob@example.test', ada.household_id);

  const refused = await ada.api('DELETE', '/account');

  assert.equal(refused.status, 403);
  assert.match(await refused.text(), /Make another caregiver its owner first/);
  assert.equal(countRows(server, 'caregivers'), 2);
  assert.equal((await ada.api('GET', '/household')).status, 200);
  await handOver(ada, bob);
  assert.equal((await ada.api('DELETE', '/account')).status, 204);
  assert.deepEqual(householdsWithoutOneOwner(server.database), []);
});

test('an ordinary caregiver deletes their account, and the owner stays the owner', async (t) => {
  const server = await serverFor(t);
  const ada = addCaregiver(server, 'ada@example.test');
  const bob = addCaregiver(server, 'bob@example.test', ada.household_id);

  assert.equal((await bob.api('DELETE', '/account')).status, 204);

  const household = householdSchema.parse(await (await ada.api('GET', '/household')).json());
  assert.equal(household.owner_caregiver_id, ada.id);
});

test('a caregiver made the owner while deleting their account is refused', async (t) => {
  const server = await serverFor(t);
  const ada = addCaregiver(server, 'ada@example.test');
  const bob = addCaregiver(server, 'bob@example.test', ada.household_id);
  server.database.interrupt(/FROM sessions/, () => {
    server.database.run('UPDATE caregivers SET is_owner = 0 WHERE id = ?', ada.id);
    server.database.run('UPDATE caregivers SET is_owner = 1 WHERE id = ?', bob.id);
  });

  assert.equal((await bob.api('DELETE', '/account')).status, 403);
  assert.equal(countRows(server, 'caregivers'), 2);
});

test('deleting an account takes the invitations and sign-ups with its address too', async (t) => {
  const server = await serverFor(t);
  const ada = addCaregiver(server, 'ada@example.test');
  const eve = addCaregiver(server, 'eve@example.test');
  await eve.api('POST', '/household/invitations', { email: ada.email });
  server.database.run("INSERT INTO sign_ups VALUES ('hash', ?, 'hash', 9e15)", ada.email);

  await ada.api('DELETE', '/account');

  assert.equal(countRows(server, 'invitations'), 0);
  assert.equal(countRows(server, 'sign_ups'), 0);
});
