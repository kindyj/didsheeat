import assert from 'node:assert/strict';
import { test } from 'node:test';

import { feedingSchedule, OPENED_AT_MS } from '../testing/index.ts';
import { dueText, isDue, nextFeedingAfter } from './next-feeding.ts';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const inUtc = () => 0;

test('the next feeding is due a day divided by the feedings per day after the last', () => {
  const dueAfter = (feedings_per_day: number) =>
    nextFeedingAfter(feedingSchedule({ feedings_per_day }), OPENED_AT_MS, inUtc).due_at_ms -
    OPENED_AT_MS;
  assert.equal(dueAfter(8), 3 * HOUR_MS);
  assert.equal(dueAfter(10), 2.4 * HOUR_MS);
  assert.equal(dueAfter(1), 24 * HOUR_MS);
  assert.ok(Number.isInteger(dueAfter(7)));
});

test('a next feeding due after midnight has the feeding amount of the day it falls on', () => {
  // Set on Friday 2 January. It goes up by 4 ml on Monday 5 January.
  const schedule = feedingSchedule({ volume_ml: 60 });
  const after = (last: string, offsetAt = inUtc) =>
    nextFeedingAfter(schedule, Date.parse(last), offsetAt).volume_ml;
  assert.equal(after('2026-01-04T20:59:00Z'), 60);
  assert.equal(after('2026-01-04T21:00:00Z'), 64);
  // The midnight is the caregiver's, five hours after that of UTC.
  assert.equal(
    after('2026-01-04T21:00:00Z', () => -300),
    60,
  );
  assert.equal(
    after('2026-01-05T02:00:00Z', () => -300),
    64,
  );
});

test('the next feeding is due from the instant itself', () => {
  assert.equal(isDue(OPENED_AT_MS, OPENED_AT_MS - 1), false);
  assert.equal(isDue(OPENED_AT_MS, OPENED_AT_MS), true);
});

test('the words say when it is due and how long until then, or when it was due', () => {
  // Due at 3:10 am.
  const words = (minutes_before: number) =>
    dueText(OPENED_AT_MS, OPENED_AT_MS - minutes_before * MINUTE_MS, inUtc);
  assert.equal(words(60), 'at 3:10 am, in\u00a01\u00a0h');
  assert.equal(words(95), 'at 3:10 am, in\u00a01\u00a0h\u00a035\u00a0min');
  // As the clock on the wall counts: it shows 2:10 am.
  assert.equal(words(59.5), 'at 3:10 am, in\u00a01\u00a0h');
  assert.equal(words(0.5), 'at 3:10 am, in\u00a01\u00a0min');
  assert.equal(words(0), 'was due at 3:10 am');
  assert.equal(words(-90), 'was due at 3:10 am');
});

test('a feeding that was due on another day is said with its weekday', () => {
  // Due at 3:10 am on Friday, which ends 20 h 50 min later.
  const wordsAfter = (minutes: number, offsetAt = inUtc) =>
    dueText(OPENED_AT_MS, OPENED_AT_MS + minutes * MINUTE_MS, offsetAt);
  assert.equal(wordsAfter(1249), 'was due at 3:10 am');
  assert.equal(wordsAfter(1250), 'was due Fri at 3:10 am');
  // The day is the caregiver's: there it was due at 10:10 pm on Thursday.
  assert.equal(
    wordsAfter(110, () => -300),
    'was due Thu at 10:10 pm',
  );
});
