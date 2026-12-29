import assert from 'node:assert/strict';
import { test } from 'node:test';

import { stashDaysLeft, stashSchema } from './index.ts';

const STASH = { volume_ml: 1200, used_volume_ml: 700, has_enough_history: true };

test('the days left are the stash divided by a seventh of what the last 7 days used', () => {
  assert.equal(stashDaysLeft(STASH), 12);
  assert.equal(stashDaysLeft({ ...STASH, volume_ml: 50 }), 0.5);
  assert.equal(stashDaysLeft({ ...STASH, volume_ml: 0 }), 0);
});

test('there are none to give with too little history, no use, or a stash below zero', () => {
  assert.equal(stashDaysLeft({ ...STASH, has_enough_history: false }), undefined);
  assert.equal(stashDaysLeft({ ...STASH, used_volume_ml: 0 }), undefined);
  assert.equal(stashDaysLeft({ ...STASH, volume_ml: -1 }), undefined);
});

test('a stash may be below zero, and what was used may not', () => {
  assert.ok(stashSchema.safeParse({ ...STASH, volume_ml: -90 }).success);
  assert.ok(!stashSchema.safeParse({ ...STASH, used_volume_ml: -1 }).success);
});
