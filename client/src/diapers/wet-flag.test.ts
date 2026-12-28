import assert from 'node:assert/strict';
import { test } from 'node:test';

import { diaper, OPENED_AT_MS } from '../testing/index.ts';
import { hasWetFlag, lastDirty, lastWet } from './wet-flag.ts';

const HOUR_MS = 60 * 60 * 1000;
const hoursAgo = (hours: number, contents = {}) =>
  diaper({ occurred_at_ms: OPENED_AT_MS - hours * HOUR_MS, ...contents });
const DIRTY = { is_wet: false, is_dirty: true };
const BOTH = { is_wet: true, is_dirty: true };

test('a diaper that was both is the last wet one and the last dirty one', () => {
  const [wet, both, dirty] = [hoursAgo(3), hoursAgo(2, BOTH), hoursAgo(1, DIRTY)];
  assert.equal(lastWet([wet, both]), both);
  assert.equal(lastDirty([wet, both]), both);
  assert.equal(lastWet([wet, both, dirty]), both);
  assert.equal(lastDirty([wet, both, dirty]), dirty);
  assert.equal(lastDirty([wet]), undefined);
  assert.equal(lastWet([dirty]), undefined);
});

test('the wet flag shows after 6 hours, and not at 6 hours', () => {
  assert.equal(hasWetFlag([hoursAgo(6)], OPENED_AT_MS), false);
  assert.equal(hasWetFlag([hoursAgo(6)], OPENED_AT_MS + 1), true);
  assert.equal(hasWetFlag([hoursAgo(-1)], OPENED_AT_MS), false);
});

test('a dirty diaper does not keep the wet flag away, and one that is both does', () => {
  assert.equal(hasWetFlag([hoursAgo(7), hoursAgo(1, DIRTY)], OPENED_AT_MS), true);
  assert.equal(hasWetFlag([hoursAgo(7), hoursAgo(1, BOTH)], OPENED_AT_MS), false);
});

test('with no wet diaper, the flag shows once diapers have been logged for more than 6 hours', () => {
  assert.equal(hasWetFlag([], OPENED_AT_MS), false);
  assert.equal(hasWetFlag([hoursAgo(6, DIRTY), hoursAgo(1, DIRTY)], OPENED_AT_MS), false);
  assert.equal(hasWetFlag([hoursAgo(7, DIRTY), hoursAgo(1, DIRTY)], OPENED_AT_MS), true);
});
