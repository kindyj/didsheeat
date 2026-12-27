import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createElement } from 'react';

import { HOUSEHOLD, refusal, openScreen } from '../testing/index.ts';
import { AcceptInvitationScreen } from './index.ts';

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

test('a refusal to join is shown, and does not offer to delete the household', async () => {
  const words = 'Make another caregiver its owner first.';
  const { text, press, visited } = await openScreen(createElement(AcceptInvitationScreen), {
    fragment: 'token=link-1',
    token: 'token-1',
    replies: [refusal(403, words)],
  });
  await press('Join');
  assert.ok(text().includes(words));
  assert.ok(!text().includes('Delete it and join'));
  assert.deepEqual(visited, []);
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
  await type('Email address', 'ada@example.test');
  await type('Password', 'correct horse');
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
