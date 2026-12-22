import assert from 'node:assert/strict';
import { test } from 'node:test';

import { RefusedError, UnreachableError } from '../api/index.ts';
import { memoryStorage } from '../testing/index.ts';
import { createSignOuts } from './sign-outs.ts';

/** Sends to a server that fails with `failure` for as long as it is set. */
function sendingTo(texts = new Map<string, string>()) {
  const server: { failure?: Error | undefined; tokens: string[] } = { tokens: [] };
  const signOut = async (token: string) => {
    server.tokens.push(token);
    if (server.failure) throw server.failure;
  };
  return { server, texts, sign_outs: createSignOuts({ storage: memoryStorage(texts), signOut }) };
}

for (const failure of [new UnreachableError('offline'), new RefusedError(503)]) {
  test(`a sign-out that fails with "${failure.message}" is sent after a restart`, async () => {
    const before = sendingTo();
    before.server.failure = failure;
    await before.sign_outs.add('token-1');
    await before.sign_outs.add('token-2');
    await before.sign_outs.sendAll();
    assert.deepEqual(before.server.tokens, ['token-1']);

    const after = sendingTo(before.texts);
    await after.sign_outs.sendAll();
    await after.sign_outs.sendAll();
    assert.deepEqual(after.server.tokens, ['token-1', 'token-2']);
    assert.equal(after.texts.size, 0);
  });
}

test('a session the server has already ended is not sent again', async () => {
  const { server, texts, sign_outs } = sendingTo();
  server.failure = new RefusedError(401);
  await sign_outs.add('token-1');
  await sign_outs.sendAll();
  assert.equal(texts.size, 0);
});

test('two calls at once send a sign-out once, and none added meanwhile is lost', async () => {
  const { server, texts, sign_outs } = sendingTo();
  await sign_outs.add('token-1');
  await Promise.all([sign_outs.sendAll(), sign_outs.sendAll(), sign_outs.add('token-2')]);
  await sign_outs.sendAll();
  assert.deepEqual(server.tokens, ['token-1', 'token-2']);
  assert.equal(texts.size, 0);
});

test('two sign-outs added at once are both kept', async () => {
  const { server, sign_outs } = sendingTo();
  await Promise.all([sign_outs.add('token-1'), sign_outs.add('token-2')]);
  await sign_outs.sendAll();
  assert.deepEqual(server.tokens, ['token-1', 'token-2']);
});
