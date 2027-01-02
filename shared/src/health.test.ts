import assert from 'node:assert/strict';
import { test } from 'node:test';

import { healthReplySchema } from './index.ts';

test('accepts a health reply', () => {
  const reply = { status: 'ok', checked_at: '2026-01-02T03:04:05.000Z', is_backup_recent: true };
  assert.deepEqual(healthReplySchema.parse(reply), reply);
  const reporting = { ...reply, requests_origin_check_would_refuse: 0 };
  assert.deepEqual(healthReplySchema.parse(reporting), reporting);
});

test('rejects another status, a time that is not a UTC instant and no word on backups', () => {
  const reply = { status: 'ok', checked_at: '2026-01-02T03:04:05.000Z', is_backup_recent: false };
  assert.equal(healthReplySchema.safeParse(reply).success, true);
  for (const change of [
    { status: 'down' },
    { checked_at: 'yesterday' },
    { is_backup_recent: undefined },
  ]) {
    assert.equal(healthReplySchema.safeParse({ ...reply, ...change }).success, false);
  }
});
