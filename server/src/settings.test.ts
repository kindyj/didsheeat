import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseSettings } from './settings.ts';

test('every setting has a default', () => {
  assert.deepEqual(parseSettings({}), {
    host: '127.0.0.1',
    port: 3000,
    data_dir: 'data',
    database_path: 'data/didsheeat.db',
    public_url: 'http://127.0.0.1:3000',
    visitor_header: undefined,
  });
});

test('reads a port', () => {
  assert.equal(parseSettings({ PORT: '8080' }).port, 8080);
});

for (const port of ['', ' ', 'three thousand', '80.5', '-1', '0x50', '65536']) {
  test(`refuses "${port}" as a port, naming the setting`, () => {
    assert.throws(() => parseSettings({ PORT: port }), /PORT must be a whole number, 0 to 65535/);
  });
}

test('the database is in the data folder unless it has a path of its own', () => {
  const DATA_DIR = '/home/data';
  assert.equal(parseSettings({ DATA_DIR }).database_path, '/home/data/didsheeat.db');
  assert.equal(parseSettings({ DATA_DIR, DATABASE_PATH: 'my.db' }).database_path, 'my.db');
});

test('the public address loses a slash at its end, so that a path can follow it', () => {
  assert.equal(parseSettings({ PUBLIC_URL: 'https://a.test/' }).public_url, 'https://a.test');
});

for (const address of ['', 'didsheeat.com', 'ftp://a.test', 'https://a.test/?q=1']) {
  test(`refuses "${address}" as the public address, naming the setting`, () => {
    assert.throws(() => parseSettings({ PUBLIC_URL: address }), /PUBLIC_URL/);
  });
}

test('reads the name of the header holding the visitor address', () => {
  const { visitor_header } = parseSettings({ VISITOR_HEADER: 'X-Visitor' });
  assert.equal(visitor_header, 'X-Visitor');
  assert.throws(() => parseSettings({ VISITOR_HEADER: 'two words' }), /VISITOR_HEADER/);
});
