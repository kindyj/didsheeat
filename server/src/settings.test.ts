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

test('refuses a port that is not a number', () => {
  assert.throws(() => parseSettings({ PORT: 'three thousand' }), /PORT/);
});
