import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { startTestServer } from './testing/test-server.ts';

test('serves the web export, with its page for every path that is not a file', async (t) => {
  // The dot in the name: a checkout can sit below a folder like .claude.
  const web_dir = await mkdtemp(join(tmpdir(), '.didsheeat-web-'));
  await writeFile(join(web_dir, 'index.html'), '<title>page</title>');
  await writeFile(join(web_dir, 'app.js'), 'script');
  const server = await startTestServer({ web_dir });
  t.after(async () => {
    await server.stop();
    await rm(web_dir, { recursive: true });
  });

  assert.equal(await (await server.request('/app.js')).text(), 'script');
  for (const path of ['/', '/some/screen']) {
    const response = await server.request(path);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), '<title>page</title>');
  }
});

test('answers an unknown API path with JSON, not the page', async (t) => {
  const server = await startTestServer();
  t.after(server.stop);

  const response = await server.request('/api/nothing-here');

  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: 'Not found.' });
});
