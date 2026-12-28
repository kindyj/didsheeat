import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Household } from '@didsheeat/shared';
import { createElement } from 'react';

import {
  HOUSEHOLD,
  offline,
  openScreen,
  refusal,
  smallBrowser,
  smallServer,
} from '../testing/index.ts';
import { PALETTES } from '../theme/index.ts';
import { CaregiverScreen, HouseholdScreen } from './index.ts';

const BOB = {
  id: '3f1b7a52-0c5e-4d0c-9c0b-2a7d5a3e9f10',
  email: 'bob@example.test',
  joined_at_ms: 2,
};
const SHARED: Household = { ...HOUSEHOLD, caregivers: [...HOUSEHOLD.caregivers, BOB] };
/** Bob owns it, and Ada is signed in. */
const BOBS: Household = { ...SHARED, owner_caregiver_id: BOB.id };
const CAT = {
  id: '6c2a9d41-7b0e-4f5a-8d3c-1e9f0a2b4c57',
  email: 'cat@example.test',
  joined_at_ms: 3,
};
const OWNER_CONTROLS = ['Make them the owner', 'Remove from the household'];

async function openHousehold(household = HOUSEHOLD, server = smallServer({ household })) {
  const screen = createElement(HouseholdScreen);
  return { server, ...(await openScreen(screen, { token: 'token-1', server })) };
}

async function openCaregiver(
  id: string,
  household: Household,
  server = smallServer({ household }),
) {
  const screen = createElement(CaregiverScreen);
  const browser = smallBrowser(`/caregiver?id=${id}`);
  return { server, ...(await openScreen(screen, { token: 'token-1', server, browser })) };
}

test('the household lists who is in it, and invites another caregiver to it', async () => {
  const { text, type, press, server } = await openHousehold();
  assert.ok(text().includes('ada@example.test (you)'));
  await type('Email address', 'bob@example.test');
  server.failure = () => refusal(409, 'They are already here.');
  await press('Send the invitation');
  assert.ok(text().includes('They are already here.'));
  server.failure = undefined;
  await press('Send the invitation');
  assert.deepEqual(server.writes()[1]?.body, { email: 'bob@example.test' });
  assert.ok(text().includes('Sent to bob@example.test'));
});

test('a caregiver who is not the owner is told who is, and is not offered to invite', async () => {
  const { text } = await openHousehold(BOBS);
  assert.ok(text().includes('Only the owner of the household, bob@example.test, can invite'));
  assert.ok(!text().includes('Send the invitation'));
});

test('the owner’s list leads to each other caregiver, and nobody else’s list leads anywhere', async () => {
  const hrefs = ({ links }: Awaited<ReturnType<typeof openHousehold>>) =>
    links().map(({ href }) => href);
  assert.deepEqual(hrefs(await openHousehold(SHARED)), ['/settings', `/caregiver?id=${BOB.id}`]);
  assert.deepEqual(hrefs(await openHousehold(BOBS)), ['/settings']);
});

test('somebody alone is told what an invitation gives, and others who sees what is here', async () => {
  const alone = (await openHousehold()).text();
  assert.ok(alone.includes('Somebody you invite sees and adds to everything recorded here.'));
  const shared = (await openHousehold(SHARED)).text();
  assert.ok(shared.includes('These people see and add to everything recorded here.'));
  assert.ok(!shared.includes('Somebody you invite'));
});

test('the list says which of them is the owner', async () => {
  assert.match((await openHousehold(SHARED)).text(), /ada@example\.test \(you\) Owner bob@/);
  assert.match((await openHousehold(BOBS)).text(), /ada@example\.test \(you\) bob@\S+ Owner/);
});

test('the household says that it is loading, and is read again on a press', async () => {
  const server = smallServer();
  const release = server.hold();
  const { text, press, catchUp } = await openHousehold(HOUSEHOLD, server);
  assert.ok(text().includes('Loading…'));
  server.failure = offline;
  release();
  await catchUp();
  assert.ok(text().includes('cannot be reached') && !text().includes('Loading…'));
  server.failure = undefined;
  await press('Try again');
  await catchUp();
  assert.ok(text().includes('ada@example.test (you)') && !text().includes('cannot be reached'));
});

test('a person’s screen offers nothing to a caregiver who is not the owner', async () => {
  const { text } = await openCaregiver(BOB.id, BOBS);
  assert.ok(text().includes(`Only the owner of the household, ${BOB.email}, can`));
  for (const label of OWNER_CONTROLS) assert.ok(!text().includes(label), label);
});

test('a person’s screen offers nothing about oneself or somebody who is not there', async () => {
  const oneself = await openCaregiver(HOUSEHOLD.signed_in_caregiver_id, SHARED);
  assert.ok(oneself.text().includes('This is you.'));
  for (const label of OWNER_CONTROLS) assert.ok(!oneself.text().includes(label), label);
  const nobody = await openCaregiver('6c2a9d41-7b0e-4f5a-8d3c-1e9f0a2b4c57', SHARED);
  assert.ok(nobody.text().includes('That person is not in your household.'));
  for (const label of OWNER_CONTROLS) assert.ok(!nobody.text().includes(label), label);
});

test('a person’s screen says that it is loading, and is read again on a press', async () => {
  const server = smallServer({ household: SHARED });
  const release = server.hold();
  const { text, press, catchUp, button } = await openCaregiver(BOB.id, SHARED, server);
  assert.ok(text().includes('Loading…'));
  server.failure = offline;
  release();
  await catchUp();
  assert.ok(text().includes('cannot be reached') && !text().includes('Loading…'));
  assert.ok(!text().includes('not in your household'), 'what was not read is not known');
  server.failure = undefined;
  await press('Try again');
  await catchUp();
  assert.ok(button('Remove from the household') && !text().includes('cannot be reached'));
});

test('removing is drawn as destructive, and handing over is not', async () => {
  const { textsReading } = await openCaregiver(BOB.id, SHARED);
  const color = (label: string) => textsReading(label)[0]?.style.color;
  assert.equal(color('Remove from the household'), PALETTES.dark.danger);
  assert.equal(color('Make them the owner'), PALETTES.dark.text);
});

test('a question about one person is not left standing for the next', async () => {
  const both = { ...SHARED, caregivers: [...SHARED.caregivers, CAT] };
  const { text, press, openParams } = await openCaregiver(BOB.id, both);
  await press('Remove from the household');
  await openParams({ id: CAT.id });
  assert.ok(text().includes(CAT.email) && !text().includes('Remove them'));
});

test('controls go away when the role passed to another while the screen was open', async () => {
  const { text, press, passTime, catchUp, server } = await openCaregiver(BOB.id, SHARED);
  await press('Remove from the household');
  server.kept.household = BOBS;
  await passTime(30_000);
  await catchUp();
  assert.ok(!text().includes('Remove them'));
  assert.deepEqual(server.writes(), []);
});
