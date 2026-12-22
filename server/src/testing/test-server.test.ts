import assert from 'node:assert/strict';
import { test } from 'node:test';

import { startTestServer } from './test-server.ts';

test('a test server given a port that fetch refuses moves to one it can reach', async (t) => {
  const server = await startTestServer({}, { port: 10080 });
  t.after(server.stop);
  assert.equal((await server.request('/api/health')).status, 200);
});
