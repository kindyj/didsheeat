import assert from 'node:assert/strict';
import { test } from 'node:test';

import { healthReplySchema } from '@didsheeat/shared';

import { openSqliteDatabase } from '../ports/sqlite-database.ts';
import { startTestServer, TEST_NOW } from '../testing/test-server.ts';

test('answers ok with the time from the clock', async (t) => {
  const server = await startTestServer();
  t.after(server.stop);

  const response = await server.request('/api/health');

  assert.equal(response.status, 200);
  assert.deepEqual(healthReplySchema.parse(await response.json()), {
    status: 'ok',
    checked_at: TEST_NOW,
  });
});

test('fails when the database does not answer', async (t) => {
  const closed_database = openSqliteDatabase(':memory:');
  closed_database.close();
  const server = await startTestServer({ database: closed_database });
  t.after(server.stop);

  const response = await server.request('/api/health');

  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), { error: 'Something went wrong. Try again.' });
  assert.equal(server.logged_errors.length, 1);
  assert.match(String(server.logged_errors[0]), /database is not open/);
});
