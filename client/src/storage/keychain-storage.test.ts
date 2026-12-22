import assert from 'node:assert/strict';
import { test } from 'node:test';

import { keychain_stub } from '../testing/index.ts';
import { keychainStorage, storageFor, webStorage } from './index.ts';

test('keeps a text in the keychain until it is removed', async () => {
  assert.equal(await keychainStorage.read('word'), null);
  await keychainStorage.write('word', 'kept');
  // Not carried to another device by a backup.
  const options = { keychainAccessible: 'WHEN_UNLOCKED_THIS_DEVICE_ONLY' };
  assert.deepEqual([...keychain_stub], [['word', { text: 'kept', options }]]);
  assert.equal(await keychainStorage.read('word'), 'kept');
  await keychainStorage.remove('word');
  assert.equal(keychain_stub.size, 0);
});

test('the website uses local storage, and the iPhone app the keychain', () => {
  assert.equal(storageFor('web'), webStorage);
  assert.equal(storageFor('ios'), keychainStorage);
});
