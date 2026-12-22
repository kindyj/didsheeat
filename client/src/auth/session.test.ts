import assert from 'node:assert/strict';
import { test } from 'node:test';

import { memoryStorage } from '../testing/index.ts';
import { createSession } from './session.ts';

test('a token is still there after the app is closed and opened', async () => {
  const storage = memoryStorage();
  await createSession(storage).start('token-1');

  const reopened = createSession(storage);
  assert.equal(reopened.getStatus(), 'loading');
  await reopened.load();
  assert.equal(reopened.getStatus(), 'signed_in');
  assert.equal(reopened.getToken(), 'token-1');
});

test('with no token kept, or none that can be read, the device is signed out', async () => {
  const unreadable = { ...memoryStorage(), read: () => Promise.reject(new Error('refused')) };
  for (const storage of [memoryStorage(), unreadable]) {
    const session = createSession(storage);
    await session.load();
    assert.equal(session.getStatus(), 'signed_out');
    assert.equal(session.getToken(), undefined);
  }
});

test('ending the session forgets the token here and on the device', async () => {
  const texts = new Map<string, string>();
  const session = createSession(memoryStorage(texts));
  await session.start('token-1');
  assert.deepEqual([...texts.values()], ['token-1']);

  await session.end();
  assert.equal(session.getStatus(), 'signed_out');
  assert.equal(texts.size, 0);
});

test('a refused token does not end the session that replaced it', async () => {
  const session = createSession(memoryStorage());
  await session.start('token-1');
  await session.start('token-2');
  await session.end('token-1');
  assert.equal(session.getToken(), 'token-2');
});

test('a token refused in one tab leaves the token another tab has kept since', async () => {
  const texts = new Map<string, string>();
  const old_tab = createSession(memoryStorage(texts));
  await old_tab.start('token-1');
  await createSession(memoryStorage(texts)).start('token-2');

  await old_tab.end('token-1');
  assert.equal(old_tab.getStatus(), 'signed_out');
  assert.deepEqual([...texts.values()], ['token-2']);
});

test('ending the session signs out here even when the storage fails', async () => {
  const storage = memoryStorage();
  const session = createSession(storage);
  await session.start('token-1');
  storage.read = () => Promise.reject(new Error('Storage is refused.'));
  await assert.rejects(session.end('token-1'), /Storage is refused/);
  assert.equal(session.getStatus(), 'signed_out');
  assert.equal(session.getToken(), undefined);
});

test('tells its listeners of each change until they stop listening', async () => {
  const session = createSession(memoryStorage());
  const heard: string[] = [];
  const stopListening = session.subscribe(() => heard.push(session.getStatus()));
  await session.load();
  await session.start('token-1');
  await session.end();
  stopListening();
  await session.start('token-2');
  assert.deepEqual(heard, ['signed_out', 'signed_in', 'signed_out']);
});
