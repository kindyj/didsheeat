import assert from 'node:assert/strict';
import { test } from 'node:test';

import { clockText, dayName, dayOf, dayRange } from './days.ts';

const HOUR_MS = 60 * 60 * 1000;
const at = (iso: string) => Date.parse(iso);
const always = (offset_mins: number) => () => offset_mins;

// New York, where the clocks went forward on 8 March 2026 and back on 1 November.
const newYork = (at_ms: number) =>
  at_ms >= at('2026-03-08T07:00Z') && at_ms < at('2026-11-01T06:00Z') ? -240 : -300;

test('an instant belongs to the day the caregiver is having, not the day in UTC', () => {
  const late_evening = at('2026-01-02T03:30Z');
  assert.equal(dayOf(late_evening, always(0)), dayOf(at('2026-01-02T12:00Z'), always(0)));
  assert.equal(dayOf(late_evening, always(-300)), dayOf(late_evening, always(0)) - 1);
  assert.equal(dayOf(at('2026-01-01T23:30Z'), always(60)), dayOf(late_evening, always(0)));
});

test('a day runs from local midnight up to the next', () => {
  const day = dayOf(at('2026-01-02T12:00Z'), always(-300));
  assert.deepEqual(dayRange(day, always(-300)), {
    from_ms: at('2026-01-02T05:00Z'),
    until_ms: at('2026-01-03T05:00Z'),
  });
});

test('a day on which the clocks change is an hour shorter or longer', () => {
  const lengthInHours = (noon: string) => {
    const { from_ms, until_ms } = dayRange(dayOf(at(noon), newYork), newYork);
    return (until_ms - from_ms) / HOUR_MS;
  };
  assert.equal(lengthInHours('2026-03-08T16:00Z'), 23);
  assert.equal(lengthInHours('2026-11-01T17:00Z'), 25);
  assert.equal(lengthInHours('2026-11-02T17:00Z'), 24);
});

test('no instant falls between two days, or in both', () => {
  const day = dayOf(at('2026-03-08T16:00Z'), newYork);
  for (const near of [day - 1, day, day + 1]) {
    assert.equal(dayRange(near, newYork).until_ms, dayRange(near + 1, newYork).from_ms);
    assert.equal(dayOf(dayRange(near, newYork).from_ms, newYork), near);
    assert.equal(dayOf(dayRange(near, newYork).until_ms - 1, newYork), near);
  }
});

test('days are named from today', () => {
  const today = dayOf(at('2026-01-02T12:00Z'), always(0));
  assert.equal(dayName(today, today), 'Today');
  assert.equal(dayName(today - 1, today), 'Yesterday');
  assert.equal(dayName(today - 2, today), 'Wed, Dec 31');
});

test('a time of day is written in the caregiver’s zone', () => {
  assert.equal(clockText(at('2026-01-02T03:05Z'), always(0)), '3:05 am');
  assert.equal(clockText(at('2026-01-02T00:00Z'), always(0)), '12:00 am');
  assert.equal(clockText(at('2026-01-02T12:00Z'), always(0)), '12:00 pm');
  assert.equal(clockText(at('2026-01-02T03:05Z'), always(-300)), '10:05 pm');
});
