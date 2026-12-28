import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Household } from '@didsheeat/shared';
import { createElement } from 'react';

import { HOUSEHOLD, offline, openScreen, refusal, smallServer } from '../testing/index.ts';
import { PALETTES } from '../theme/index.ts';
import { AccountScreen } from './index.ts';

const BOB = {
  id: '3f1b7a52-0c5e-4d0c-9c0b-2a7d5a3e9f10',
  email: 'bob@example.test',
  joined_at_ms: 2,
};
/** The signed-in caregiver, Ada, owns it. */
const SHARED: Household = { ...HOUSEHOLD, caregivers: [...HOUSEHOLD.caregivers, BOB] };
/** Bob owns it, and Ada is signed in. */
const BOBS: Household = { ...SHARED, owner_caregiver_id: BOB.id };
const HANDED_OVER_FIRST =
  'You are the owner of a household with other people in it. Make another caregiver its owner first.';

async function openAccount(household = HOUSEHOLD, server = smallServer({ household })) {
  const opened = await openScreen(createElement(AccountScreen), { token: 'token-1', server });
  await opened.catchUp();
  return { server, ...opened };
}

test('the account leads to the privacy policy, the terms and signing out', async () => {
  const { text, links, press, session } = await openAccount();
  assert.ok(text().includes('ada@example.test'));
  assert.deepEqual(
    links().map(({ href }) => href),
    ['/settings', '/privacy', '/terms'],
  );
  await press('Sign out');
  assert.equal(session.getStatus(), 'signed_out');
});

test('an account is deleted only after a second press, and then the device is signed out', async () => {
  const { text, press, server, session } = await openAccount();
  await press('Delete my account');
  assert.deepEqual(server.writes(), []);
  assert.ok(text().includes('cannot be undone'));
  assert.ok(text().includes('make one of them the owner first'));

  server.failure = offline;
  await press('Delete it for good');
  assert.ok(text().includes('cannot be reached'));
  assert.equal(session.getStatus(), 'signed_in');

  server.failure = undefined;
  await press('Delete it for good');
  const { method, url } = server.writes()[1] ?? {};
  assert.deepEqual([method, url], ['DELETE', 'https://example.test/api/account']);
  assert.equal(session.getStatus(), 'signed_out');
});

test('the deletion can be thought better of', async () => {
  const { text, press, server } = await openAccount();
  await press('Delete my account');
  await press('Keep my account');
  assert.ok(!text().includes('cannot be undone'));
  assert.deepEqual(server.writes(), []);
});

test('an owner with others in the household is given the reason in place of leaving', async () => {
  const { text, button } = await openAccount(SHARED);
  assert.ok(text().includes(`Leave this household ${HANDED_OVER_FIRST}`));
  assert.throws(() => button('Leave this household'));
  assert.ok(button('Delete my account') && button('Sign out'));
});

test('a caregiver who is not the owner may leave, sign out and delete the account', async () => {
  const { text, button } = await openAccount(BOBS);
  for (const label of ['Leave this household', 'Delete my account', 'Sign out']) {
    assert.ok(button(label), label);
  }
  assert.ok(!text().includes(HANDED_OVER_FIRST));
});

test('a caregiver who has become the owner since still sees the server refuse', async () => {
  const { text, press, server } = await openAccount(BOBS);
  await press('Leave this household');
  server.failure = () => refusal(403, HANDED_OVER_FIRST);
  await press('Yes, leave');
  assert.ok(text().includes(HANDED_OVER_FIRST));
  assert.ok(text().includes('Stay in this household'));
});

test('what stands above a question stays while it is asked, so its answer comes lower', async () => {
  const { text, press } = await openAccount(BOBS);
  const above_leaving = 'You get an empty household of your own.';
  const above_deleting = 'Deletes your email address and password,';
  assert.ok(text().includes(above_leaving) && text().includes(above_deleting));
  await press('Leave this household');
  await press('Delete my account');
  assert.match(
    text(),
    /You get an empty household of your own\..*Leave this household\?.*Yes, leave/,
  );
  assert.match(text(), /Deletes your email address and password,.*cannot be undone.*for good/);
});

test('deleting says at once that somebody alone deletes the babies too', async () => {
  const { text } = await openAccount();
  assert.ok(
    text().includes('and the babies and every entry too if nobody else is in your household'),
  );
});

test('leaving is not offered to somebody who is alone', async () => {
  assert.ok(!(await openAccount()).text().includes('Leave this household'));
});

test('leaving and deleting are drawn as destructive, and signing out is not', async () => {
  const { textsReading } = await openAccount(BOBS);
  // The first of two equal words is the heading.
  const color = (label: string) => textsReading(label).at(-1)?.style.color;
  assert.equal(color('Leave this household'), PALETTES.dark.danger);
  assert.equal(color('Delete my account'), PALETTES.dark.danger);
  assert.equal(color('Sign out'), PALETTES.dark.text);
});

test('signing out and deleting wait for nothing, and leaving waits for the household', async () => {
  const server = smallServer({ household: BOBS });
  const release = server.hold();
  const { text, press, button, catchUp } = await openAccount(BOBS, server);
  assert.ok(text().includes('Loading…'));
  assert.ok(button('Sign out') && button('Delete my account'));
  assert.ok(!text().includes('Leave this household'));

  server.failure = offline;
  release();
  await catchUp();
  assert.ok(text().includes('cannot be reached') && !text().includes('Loading…'));
  assert.ok(button('Sign out') && button('Delete my account'));

  server.failure = undefined;
  await press('Try again');
  await catchUp();
  assert.ok(button('Leave this household'));
});
