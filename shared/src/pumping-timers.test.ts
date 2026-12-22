import assert from 'node:assert/strict';
import { test } from 'node:test';

import { pumpingTimerStopSchema, pumpingTimerWriteSchema } from './index.ts';

const START_OF_2000_MS = Date.UTC(2000, 0, 1);
const TIMER = {
  started_at_ms: START_OF_2000_MS,
  utc_offset_mins: 0,
  updated_at_ms: START_OF_2000_MS,
};

test('a pumping timer starts and stops no earlier than the year 2000', () => {
  assert.deepEqual(pumpingTimerWriteSchema.parse(TIMER), TIMER);
  const before_ms = START_OF_2000_MS - 1;
  for (const early of [{ started_at_ms: before_ms }, { updated_at_ms: before_ms }]) {
    assert.equal(pumpingTimerWriteSchema.safeParse({ ...TIMER, ...early }).success, false);
  }
  assert.equal(pumpingTimerStopSchema.safeParse({ stopped_at_ms: before_ms }).success, false);
});
