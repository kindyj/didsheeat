import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createElement } from 'react';

import { refusal, openScreen } from '../testing/index.ts';
import { AcceptInvitationScreen } from './index.ts';

const CAREGIVER_ID = '7d3f0c52-6a0e-4a53-9a55-0f6a4a0f7b11';
const HOUSEHOLD = {
  id: '0b9d4f0e-55c1-4c36-8f5e-6a1d5d0a2c22',
  display_units: 'us',
  caregivers: [{ id: CAREGIVER_ID, email: 'ada@example.test', joined_at_ms: 1 }],
  signed_in_caregiver_id: CAREGIVER_ID,
};

const WARNING = 'Joining this one deletes it.';

const accepting = (is_household_deletion_confirmed: boolean) => ({
  method: 'POST',
  url: 'https://example.test/api/invitations/accept',
  token: 'Bearer token-1',
  body: { token: 'link-1', is_household_deletion_confirmed },
});

test('joining sends the token of the link in the body, and goes home', async () => {
  const { press, requests, visited } = await openScreen(createElement(AcceptInvitationScreen), {
    fragment: 'token=link-1',
    token: 'token-1',
    replies: [Response.json(HOUSEHOLD)],
  });
  await press('Join');
  assert.deepEqual(requests, [accepting(false)]);
  assert.deepEqual(visited, ['replace /']);
});

test('a household is deleted only after its warning', async () => {
  const { text, press, requests, visited } = await openScreen(
    createElement(AcceptInvitationScreen),
    {
      fragment: 'token=link-1',
      token: 'token-1',
      replies: [refusal(409, WARNING), Response.json(HOUSEHOLD)],
    },
  );
  await press('Join');
  assert.deepEqual(requests, [accepting(false)]);
  assert.deepEqual(visited, []);
  assert.ok(text().includes(WARNING));

  await press('Delete it and join');
  assert.deepEqual(requests, [accepting(false), accepting(true)]);
  assert.deepEqual(visited, ['replace /']);
});

test('a warning given for one invitation is not carried over to the next', async () => {
  const { text, press, requests, openFragment } = await openScreen(
    createElement(AcceptInvitationScreen),
    {
      fragment: 'token=link-0',
      token: 'token-1',
      replies: [refusal(409, WARNING), refusal(409, WARNING)],
    },
  );
  await press('Join');
  assert.ok(text().includes(WARNING));

  await openFragment('token=link-1');
  assert.ok(!text().includes(WARNING));
  await press('Join');
  assert.deepEqual(requests[1], accepting(false));
});

test('a signed-out caregiver signs in on the same screen, which keeps the link', async () => {
  const { text, type, press, requests, session, visited } = await openScreen(
    createElement(AcceptInvitationScreen),
    {
      fragment: 'token=link-1',
      replies: [Response.json({ token: 'token-1', expires_at_ms: 1 })],
    },
  );
  assert.ok(text().includes('Sign in to join the household'));
  type('Email address', 'ada@example.test');
  type('Password', 'correct horse');
  await press('Sign in');
  assert.deepEqual(
    requests.map(({ url }) => url),
    ['https://example.test/api/sign-in'],
  );
  assert.equal(session.getStatus(), 'signed_in');
  assert.deepEqual(visited, []);
  assert.ok(text().includes('Join the household'));
});

test('an invitation link without its token says it is not complete', async () => {
  const { text } = await openScreen(createElement(AcceptInvitationScreen), { token: 'token-1' });
  assert.ok(text().includes('This link is not complete'));
});
