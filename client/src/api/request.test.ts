import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createApi } from './request.ts';

const REPLY = { status: 'ok', checked_at: '2026-01-02T03:04:05.000Z' };

test('reads the health route below the base address', async () => {
  const requested: unknown[] = [];
  const api = createApi('https://example.test', async (url) => {
    requested.push(url);
    return Response.json(REPLY);
  });

  assert.deepEqual(await api.getHealth(), REPLY);
  assert.deepEqual(requested, ['https://example.test/api/health']);
});

test('fails on an error status and on a reply of another shape', async () => {
  const failing = createApi('', async () => Response.json({ error: 'no' }, { status: 500 }));
  await assert.rejects(failing.getHealth(), /500/);

  const unexpected = createApi('', async () => Response.json({ status: 'odd' }));
  await assert.rejects(unexpected.getHealth());
});
