import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseSettings } from './settings.ts';

test('every setting has a default', () => {
  assert.deepEqual(parseSettings({}), {
    host: '127.0.0.1',
    port: 3000,
    database_path: 'data/didsheeat.db',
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
