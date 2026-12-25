import assert from 'node:assert/strict';
import { test } from 'node:test';

import { noContent, recordedServer, refusal } from '../testing/index.ts';
import { createApi } from './request.ts';

const REPLY = { status: 'ok', checked_at: '2026-01-02T03:04:05.000Z', is_backup_recent: true };
const ACCEPTING = { token: 'link-1', is_household_deletion_confirmed: false };

function apiAnswering(...replies: (Response | Error)[]) {
  const { requests, send } = recordedServer(...replies);
  const ended_tokens: string[] = [];
  const session = {
    getToken: () => 'token-1',
    end: async (token: string) => void ended_tokens.push(token),
  };
  const api = createApi({ base_url: 'https://example.test', session, send });
  return { api, requests, ended_tokens };
}

test('reads the health route below the base address', async () => {
  const { api, requests } = apiAnswering(Response.json(REPLY));
  assert.deepEqual(await api.getHealth(), REPLY);
  assert.deepEqual(requests, [
    { method: 'GET', url: 'https://example.test/api/health', token: null, body: undefined },
  ]);
});

test('fails on an error status and on a reply of another shape', async () => {
  const failing = apiAnswering(refusal(500, 'Something broke.'));
  await assert.rejects(failing.api.getHealth(), { status: 500, message: 'Something broke.' });
  await assert.rejects(apiAnswering(Response.json({ status: 'odd' })).api.getHealth());
});

test('an error page from something in front of the server is not shown', async () => {
  const { api } = apiAnswering(new Response('<h1>Bad gateway</h1>', { status: 502 }));
  await assert.rejects(api.getHealth(), {
    status: 502,
    message: 'Something went wrong. Try again.',
  });
});

test('a request that gets no answer says so, and keeps the caregiver signed in', async () => {
  const { api, ended_tokens } = apiAnswering(new TypeError('Failed to fetch'));
  await assert.rejects(api.acceptInvitation(ACCEPTING), /cannot be reached/);
  assert.deepEqual(ended_tokens, []);
});

test('sends the token to a route that needs a caregiver', async () => {
  const { api, requests } = apiAnswering(refusal(400, 'Expired.'));
  await assert.rejects(api.acceptInvitation(ACCEPTING), { status: 400 });
  assert.equal(requests[0]?.token, 'Bearer token-1');
});

test('a 401 ends the session whose token was refused', async () => {
  const { api, ended_tokens } = apiAnswering(refusal(401, 'Sign in to continue.'));
  await assert.rejects(api.acceptInvitation(ACCEPTING), { status: 401 });
  assert.deepEqual(ended_tokens, ['token-1']);
});

test('a 401 to an older token leaves the session that replaced it', async () => {
  const { api, ended_tokens } = apiAnswering(refusal(401, 'Sign in to continue.'));
  await assert.rejects(api.signOut('token-0'), { status: 401 });
  assert.deepEqual(ended_tokens, ['token-0']);
});

test('a 401 keeps the server’s words when the token cannot be removed', async () => {
  const { send } = recordedServer(refusal(401, 'Sign in to continue.'));
  const session = {
    getToken: () => 'token-1',
    end: () => Promise.reject(new Error('Storage is refused.')),
  };
  const api = createApi({ base_url: '', session, send });
  await assert.rejects(api.acceptInvitation(ACCEPTING), { message: 'Sign in to continue.' });
});

test('a wrong password sends no token and ends no session', async () => {
  const { api, requests, ended_tokens } = apiAnswering(refusal(401, 'No account has that.'));
  await assert.rejects(api.signIn({ email: 'ada@example.test', password: 'wrong' }), {
    message: 'No account has that.',
  });
  assert.equal(requests[0]?.token, null);
  assert.deepEqual(ended_tokens, []);
});

test('signing out sends the token it is given, not the one the session holds', async () => {
  const { api, requests } = apiAnswering(noContent());
  await api.signOut('token-0');
  assert.equal(requests[0]?.token, 'Bearer token-0');
});

test('says when the server answers, even with a refusal, and not when nothing answers', async () => {
  let answers = 0;
  const { send } = recordedServer(refusal(500, 'no'), new TypeError('Failed to fetch'));
  const session = { getToken: () => undefined, end: async () => undefined };
  const onAnswer = () => void (answers += 1);
  const api = createApi({ base_url: '', session, onAnswer, send });
  await assert.rejects(api.getHealth());
  assert.equal(answers, 1);
  await assert.rejects(api.getHealth());
  assert.equal(answers, 1);
});
