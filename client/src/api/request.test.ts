import assert from 'node:assert/strict';
import { test } from 'node:test';

import { noContent, recordedServer, refusal } from '../testing/index.ts';
import { createApi } from './request.ts';

const REPLY = { status: 'ok', checked_at: '2026-01-02T03:04:05.000Z' };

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
  await assert.rejects(api.signOut(), /cannot be reached/);
  assert.deepEqual(ended_tokens, []);
});

test('sends the token to a route that needs a caregiver', async () => {
  const { api, requests } = apiAnswering(noContent());
  await api.signOut();
  assert.equal(requests[0]?.token, 'Bearer token-1');
});

test('a 401 ends the session whose token was refused', async () => {
  const { api, ended_tokens } = apiAnswering(refusal(401, 'Sign in to continue.'));
  await assert.rejects(api.signOut(), { status: 401 });
  assert.deepEqual(ended_tokens, ['token-1']);
});

test('a wrong password sends no token and ends no session', async () => {
  const { api, requests, ended_tokens } = apiAnswering(refusal(401, 'No account has that.'));
  await assert.rejects(api.signIn({ email: 'ada@example.test', password: 'wrong' }), {
    message: 'No account has that.',
  });
  assert.equal(requests[0]?.token, null);
  assert.deepEqual(ended_tokens, []);
});
