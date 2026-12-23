import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test, type TestContext } from 'node:test';

import { householdSchema } from '@didsheeat/shared';

import { addCaregiver, handOver, mailedToken, type TestCaregiver } from '../testing/caregivers.ts';
import { householdsWithoutOneOwner } from '../testing/schema-walk.ts';
import { startTestServer, type TestServer } from '../testing/test-server.ts';

/** Ada owns the household. Bob and Cal are ordinary caregivers in it. */
async function sharedHousehold(t: TestContext) {
  const server = await startTestServer();
  t.after(server.stop);
  const ada = addCaregiver(server, 'ada@example.test');
  const bob = addCaregiver(server, 'bob@example.test', ada.household_id);
  const cal = addCaregiver(server, 'cal@example.test', ada.household_id);
  return { server, ada, bob, cal };
}

async function householdOf(caregiver: TestCaregiver) {
  return householdSchema.parse(await (await caregiver.api('GET', '/household')).json());
}

const ownerFor = async (caregiver: TestCaregiver) =>
  (await householdOf(caregiver)).owner_caregiver_id;

const countInvitations = ({ database }: TestServer) =>
  database.all('SELECT * FROM invitations').length;

const CONFIRMED = { is_household_deletion_confirmed: true };

test('whoever starts a household owns it, and everyone in it is told who does', async (t) => {
  const { server, ada, bob } = await sharedHousehold(t);
  const eve = addCaregiver(server, 'eve@example.test');
  assert.equal(await ownerFor(eve), eve.id);
  assert.equal(await ownerFor(ada), ada.id);
  assert.equal(await ownerFor(bob), ada.id);
});

test('only the owner invites', async (t) => {
  const { server, ada, bob } = await sharedHousehold(t);
  const body = { email: 'eve@example.test' };

  assert.equal((await bob.api('POST', '/household/invitations', body)).status, 403);
  assert.deepEqual(server.mail.sent, []);
  assert.equal(countInvitations(server), 0);

  assert.equal((await ada.api('POST', '/household/invitations', body)).status, 204);
  assert.equal(server.mail.sent.length, 1);
});

test('only the owner removes, and nobody removes the owner', async (t) => {
  const { ada, bob, cal } = await sharedHousehold(t);
  for (const other of [ada, bob, cal]) {
    assert.equal((await bob.api('DELETE', `/household/caregivers/${other.id}`)).status, 403);
  }
  assert.equal((await householdOf(ada)).caregivers.length, 3);

  assert.equal((await ada.api('DELETE', `/household/caregivers/${cal.id}`)).status, 204);

  assert.equal(await ownerFor(cal), cal.id);
  assert.equal(await ownerFor(bob), ada.id);
});

test('the owner hands the household over, and with it the right to invite and remove', async (t) => {
  const { server, ada, bob, cal } = await sharedHousehold(t);

  const response = await ada.api('PUT', '/household/owner', { caregiver_id: cal.id });

  assert.equal(response.status, 200);
  assert.equal(householdSchema.parse(await response.json()).owner_caregiver_id, cal.id);
  assert.deepEqual(householdsWithoutOneOwner(server.database), []);
  const invited = { email: 'eve@example.test' };
  assert.equal((await ada.api('POST', '/household/invitations', invited)).status, 403);
  assert.equal((await ada.api('DELETE', `/household/caregivers/${bob.id}`)).status, 403);
  assert.equal((await cal.api('POST', '/household/invitations', invited)).status, 204);
  assert.equal((await cal.api('DELETE', `/household/caregivers/${ada.id}`)).status, 204);
  assert.equal(await ownerFor(ada), ada.id);
});

test('only the owner hands the household over, and only to somebody in it', async (t) => {
  const { server, ada, bob, cal } = await sharedHousehold(t);
  const eve = addCaregiver(server, 'eve@example.test');
  const name = (caregiver: TestCaregiver, body: unknown) =>
    caregiver.api('PUT', '/household/owner', body);

  assert.equal((await name(bob, { caregiver_id: bob.id })).status, 403);
  assert.equal((await name(bob, { caregiver_id: cal.id })).status, 403);
  assert.equal((await name(ada, { caregiver_id: eve.id })).status, 404);
  assert.equal((await name(ada, { caregiver_id: 'bob' })).status, 400);
  assert.equal((await name(ada, {})).status, 400);

  assert.equal(await ownerFor(ada), ada.id);
  assert.equal(await ownerFor(eve), eve.id);
});

test('handing over ends the invitations of the owner before, and naming oneself ends none', async (t) => {
  const { server, ada, bob } = await sharedHousehold(t);
  const eve = addCaregiver(server, 'eve@example.test');
  await ada.api('POST', '/household/invitations', { email: eve.email });
  const token = mailedToken(server, eve.email);

  await handOver(ada, ada);
  assert.equal(countInvitations(server), 1);
  assert.equal(await ownerFor(ada), ada.id);

  await handOver(ada, bob);
  const response = await eve.api('POST', '/invitations/accept', { token, ...CONFIRMED });
  assert.equal(response.status, 400);
  assert.equal(await ownerFor(eve), eve.id);
});

test('an owner leaves only after handing the household over', async (t) => {
  const { ada, bob } = await sharedHousehold(t);

  const refused = await ada.api('POST', '/household/leave');

  assert.equal(refused.status, 403);
  assert.match(await refused.text(), /Make another caregiver its owner first/);
  assert.equal((await householdOf(ada)).id, ada.household_id);
  await handOver(ada, bob);
  assert.equal((await ada.api('POST', '/household/leave')).status, 200);
  assert.equal(await ownerFor(ada), ada.id);
  assert.equal(await ownerFor(bob), bob.id);
});

test('an owner joins another household only after handing over, whatever they confirm', async (t) => {
  const { server, ada, bob } = await sharedHousehold(t);
  const eve = addCaregiver(server, 'eve@example.test');
  await eve.api('POST', '/household/invitations', { email: ada.email });
  const body = { token: mailedToken(server, ada.email), ...CONFIRMED };

  assert.equal((await ada.api('POST', '/invitations/accept', body)).status, 403);
  assert.equal((await householdOf(ada)).id, ada.household_id);

  await handOver(ada, bob);
  assert.equal((await ada.api('POST', '/invitations/accept', body)).status, 200);
  assert.equal(await ownerFor(ada), eve.id);
  assert.equal(await ownerFor(bob), bob.id);
});

test('an invited caregiver joins as an ordinary one, and owns the household they leave for', async (t) => {
  const { server, ada } = await sharedHousehold(t);
  const eve = addCaregiver(server, 'eve@example.test');
  await ada.api('POST', '/household/invitations', { email: eve.email });
  const token = mailedToken(server, eve.email);

  await eve.api('POST', '/invitations/accept', { token, ...CONFIRMED });
  assert.equal(await ownerFor(eve), ada.id);

  assert.equal((await eve.api('POST', '/household/leave')).status, 200);
  assert.equal(await ownerFor(eve), eve.id);
  assert.equal(await ownerFor(ada), ada.id);
});

const OWNERS_REQUESTS = [
  { method: 'POST', path: '/household/invitations', body: { email: 'eve@example.test' } },
  { method: 'DELETE', path: '/household/caregivers/:cal_id' },
  { method: 'PUT', path: '/household/owner', body: { caregiver_id: ':cal_id' } },
];

for (const { method, path, body } of OWNERS_REQUESTS) {
  test(`${method} ${path}: refused to one who stopped being the owner meanwhile`, async (t) => {
    const { server, ada, bob, cal } = await sharedHousehold(t);
    const sent: unknown = JSON.parse(JSON.stringify(body ?? {}).replace(':cal_id', cal.id));
    makeOwnerDuringRequest(server, ada, bob);

    const response = await ada.api(method, path.replace(':cal_id', cal.id), sent);

    assert.equal(response.status, 403);
    assert.equal(await ownerFor(cal), bob.id);
    assert.equal(countInvitations(server), 0);
  });
}

for (const { method, path, body } of OWNERS_REQUESTS) {
  test(`${method} ${path}: refused to one who owns another household by then`, async (t) => {
    const { server, ada, bob, cal } = await sharedHousehold(t);
    const sent: unknown = JSON.parse(JSON.stringify(body ?? {}).replace(':cal_id', cal.id));
    const oldHousehold = () => [
      server.database.all('SELECT * FROM caregivers WHERE household_id = ?', ada.household_id),
      server.database.all('SELECT * FROM invitations WHERE household_id = ?', ada.household_id),
    ];
    let before: unknown;
    server.database.interrupt(/FROM sessions/, () => {
      moveToOwnHousehold(server, ada, bob);
      before = oldHousehold();
    });

    const response = await ada.api(method, path.replace(':cal_id', cal.id), sent);

    assert.equal(response.status, 403);
    assert.deepEqual(oldHousehold(), before);
    assert.equal(await ownerFor(ada), ada.id);
    assert.equal(await ownerFor(cal), bob.id);
  });
}

test('leaving is refused to one who became the owner meanwhile', async (t) => {
  const { server, ada, bob } = await sharedHousehold(t);
  makeOwnerDuringRequest(server, ada, bob);
  assert.equal((await bob.api('POST', '/household/leave')).status, 403);
  assert.equal(await ownerFor(ada), bob.id);
});

/** Gives the owner a fresh household of their own, and the old one to the next owner. */
function moveToOwnHousehold({ database }: TestServer, owner: TestCaregiver, next: TestCaregiver) {
  const fresh_id = randomUUID();
  database.run("INSERT INTO households VALUES (?, 'us', 1)", fresh_id);
  database.run('UPDATE caregivers SET household_id = ? WHERE id = ?', fresh_id, owner.id);
  database.run('UPDATE caregivers SET is_owner = 1 WHERE id = ?', next.id);
}

/** Passes the role on just after the next request has read who it is from. */
function makeOwnerDuringRequest(
  { database }: TestServer,
  owner: TestCaregiver,
  next: TestCaregiver,
) {
  database.interrupt(/FROM sessions/, () => {
    database.run('UPDATE caregivers SET is_owner = 0 WHERE id = ?', owner.id);
    database.run('UPDATE caregivers SET is_owner = 1 WHERE id = ?', next.id);
  });
}
