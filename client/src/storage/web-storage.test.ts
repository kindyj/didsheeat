import assert from 'node:assert/strict';
import { test } from 'node:test';

import { webStorage } from './index.ts';

test('keeps a text in the browser’s local storage until it is removed', async (context) => {
  const texts = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => texts.get(key) ?? null,
    setItem: (key: string, text: string) => void texts.set(key, text),
    removeItem: (key: string) => void texts.delete(key),
  };
  Object.defineProperty(globalThis, 'localStorage', { value: localStorage, configurable: true });
  context.after(() => Reflect.deleteProperty(globalThis, 'localStorage'));

  assert.equal(await webStorage.read('word'), null);
  await webStorage.write('word', 'kept');
  assert.equal(texts.get('word'), 'kept');
  assert.equal(await webStorage.read('word'), 'kept');
  await webStorage.remove('word');
  assert.equal(texts.size, 0);
});
