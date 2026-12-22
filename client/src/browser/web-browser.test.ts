import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test, type TestContext } from 'node:test';

import { browserFor, webBrowser } from './index.ts';

function standIn(context: TestContext, name: string, value: unknown) {
  const own = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { value, configurable: true });
  context.after(() => {
    if (own) Object.defineProperty(globalThis, name, own);
    else Reflect.deleteProperty(globalThis, name);
  });
}

test('there is a browser on the website, and none in the iPhone app', () => {
  assert.equal(browserFor('web'), webBrowser);
  assert.equal(browserFor('ios'), undefined);
});

test('taking the query leaves the address and its history entry without it', (context) => {
  const replaced: unknown[][] = [];
  standIn(context, 'window', {
    location: { pathname: '/some/page', search: '?code=4%2Fa%2Bb&state=s', hash: '#part' },
    history: {
      state: { id: 'entry-1' },
      replaceState: (...entry: unknown[]) => void replaced.push(entry),
    },
  });

  const query = webBrowser.takeQuery();

  assert.deepEqual(Object.fromEntries(query), { code: '4/a+b', state: 's' });
  assert.deepEqual(replaced, [[{ id: 'entry-1' }, '', '/some/page']]);
});

test('leaving goes to the address in this tab, and the origin is the page’s own', (context) => {
  const visited: string[] = [];
  const location = {
    origin: 'https://example.test',
    assign: (address: string) => void visited.push(address),
  };
  standIn(context, 'window', { location });
  webBrowser.leaveFor('https://elsewhere.test/?a=1');
  assert.deepEqual(visited, ['https://elsewhere.test/?a=1']);
  assert.equal(webBrowser.origin, 'https://example.test');
});

test('keeps a text for the tab until it is removed', async (context) => {
  const texts = new Map<string, string>();
  standIn(context, 'sessionStorage', {
    getItem: (key: string) => texts.get(key) ?? null,
    setItem: (key: string, text: string) => void texts.set(key, text),
    removeItem: (key: string) => void texts.delete(key),
  });
  const { tab_storage } = webBrowser;
  assert.equal(await tab_storage.read('word'), null);
  await tab_storage.write('word', 'kept');
  assert.equal(await tab_storage.read('word'), 'kept');
  await tab_storage.remove('word');
  assert.equal(texts.size, 0);
});

test('takes its random bytes from the browser’s own generator', (context) => {
  standIn(context, 'crypto', { getRandomValues: (bytes: Uint8Array) => bytes.fill(7) });
  assert.deepEqual(webBrowser.randomBytes(3), new Uint8Array([7, 7, 7]));
});

test('makes new random bytes each time, and the SHA-256 of a text', async () => {
  const [first, second] = [webBrowser.randomBytes(32), webBrowser.randomBytes(32)];
  assert.equal(first.length, 32);
  assert.notDeepEqual(first, second);
  assert.deepEqual(
    Buffer.from(await webBrowser.sha256('a text')),
    createHash('sha256').update('a text').digest(),
  );
});
