import assert from 'node:assert/strict';
import { test } from 'node:test';

import { healthReplySchema } from './index.ts';

test('accepts a health reply', () => {
  const reply = { status: 'ok', checked_at: '2026-01-02T03:04:05.000Z' };
  assert.deepEqual(healthReplySchema.parse(reply), reply);
});

test('rejects another status and a time that is not a UTC instant', () => {
  const checked_at = '2026-01-02T03:04:05.000Z';
  assert.equal(healthReplySchema.safeParse({ status: 'down', checked_at }).success, false);
  assert.equal(
    healthReplySchema.safeParse({ status: 'ok', checked_at: 'yesterday' }).success,
    false,
  );
});
