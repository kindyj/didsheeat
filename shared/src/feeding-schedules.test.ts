import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  feedingAmountOn,
  feedingScheduleWriteSchema,
  WEEKDAYS,
  type FeedingScheduleWrite,
} from './index.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const dayNumber = (date: string) => Date.parse(date) / DAY_MS;

/** Set on a Friday at noon in New York. */
const SCHEDULE: FeedingScheduleWrite = {
  volume_ml: 100,
  step_volume_ml: 4,
  step_weekdays: ['monday', 'thursday'],
  maximum_volume_ml: null,
  is_paused: false,
  set_at_ms: Date.parse('2026-01-02T17:00:00Z'),
  utc_offset_mins: -300,
  updated_at_ms: Date.parse('2026-01-02T17:00:00Z'),
};
const amountOn = (date: string, changed: Partial<FeedingScheduleWrite> = {}) =>
  feedingAmountOn({ ...SCHEDULE, ...changed }, dayNumber(date));

test('the amount goes up on each of the chosen weekdays and stays between them', () => {
  const amounts = [
    ['2026-01-02', 100],
    ['2026-01-04', 100],
    ['2026-01-05', 104],
    ['2026-01-07', 104],
    ['2026-01-08', 108],
    ['2026-01-11', 108],
    ['2026-01-12', 112],
    ['2026-03-02', 168],
  ] as const;
  for (const [date, volume_ml] of amounts) assert.equal(amountOn(date), volume_ml, date);
});

test('every weekday is the one the calendar gives it', () => {
  for (const [weekday_number, weekday] of WEEKDAYS.entries()) {
    const raised = Array.from({ length: 7 }, (_, index) => dayNumber('2026-01-03') + index).filter(
      (day) => {
        const schedule = { ...SCHEDULE, step_weekdays: [weekday] };
        return feedingAmountOn(schedule, day) > feedingAmountOn(schedule, day - 1);
      },
    );
    assert.deepEqual(
      raised.map((day) => new Date(day * DAY_MS).getUTCDay()),
      [weekday_number],
    );
  }
});

test('the amount set on a day it goes up is the amount of that day', () => {
  const monday = { set_at_ms: Date.parse('2026-01-05T17:00:00Z') };
  assert.equal(amountOn('2026-01-05', monday), 100);
  assert.equal(amountOn('2026-01-07', monday), 100);
  assert.equal(amountOn('2026-01-08', monday), 104);
});

test('the day it was set is that of the caregiver who set it', () => {
  // Late on Sunday in New York is already Monday in UTC.
  const sunday_evening = { set_at_ms: Date.parse('2026-01-05T03:00:00Z') };
  assert.equal(amountOn('2026-01-04', sunday_evening), 100);
  assert.equal(amountOn('2026-01-05', sunday_evening), 104);
  assert.equal(amountOn('2026-01-05', { ...sunday_evening, utc_offset_mins: 0 }), 100);
});

test('it is never less than what was set, where the day it was set has not come yet', () => {
  const monday = { set_at_ms: Date.parse('2026-01-05T17:00:00Z') };
  assert.equal(amountOn('2026-01-04', monday), 100);
});

test('a maximum is reached and not passed', () => {
  const upTo = (maximum_volume_ml: number) => ({ maximum_volume_ml });
  assert.equal(amountOn('2026-01-08', upTo(110)), 108);
  assert.equal(amountOn('2026-01-12', upTo(110)), 110);
  assert.equal(amountOn('2027-01-01', upTo(110)), 110);
  assert.equal(amountOn('2026-01-12', upTo(100)), 100);
});

test('with no maximum it stops at the most a bottle can be logged with', () => {
  assert.equal(amountOn('2046-01-01'), 2000);
});

test('a paused schedule stays at its amount', () => {
  assert.equal(amountOn('2026-03-02', { is_paused: true }), 100);
});

const isTaken = (changed: object) =>
  feedingScheduleWriteSchema.safeParse({ ...SCHEDULE, ...changed }).success;

test('a schedule is taken as it is sent', () => {
  assert.deepEqual(feedingScheduleWriteSchema.parse(SCHEDULE), SCHEDULE);
  assert.ok(isTaken({ maximum_volume_ml: SCHEDULE.volume_ml }));
  assert.ok(isTaken({ step_weekdays: WEEKDAYS }));
  assert.ok(isTaken({ volume_ml: 2000, step_volume_ml: 2000, maximum_volume_ml: 2000 }));
});

test('amounts are whole millilitres from 1 to 2,000', () => {
  for (const field of ['volume_ml', 'step_volume_ml', 'maximum_volume_ml']) {
    // Alone, so that it is not the maximum that refuses the amount.
    const small = { volume_ml: 1, maximum_volume_ml: null };
    for (const wrong of [0, -4, 1.5, 2001, '4']) {
      assert.equal(isTaken({ ...small, [field]: wrong }), false, `${field} ${wrong}`);
    }
  }
  assert.equal(isTaken({ volume_ml: null }), false);
  assert.equal(isTaken({ step_volume_ml: null }), false);
});

test('a maximum is no less than the amount', () => {
  assert.equal(isTaken({ maximum_volume_ml: SCHEDULE.volume_ml - 1 }), false);
});

test('it goes up on one weekday at least, each named once', () => {
  for (const step_weekdays of [[], ['monday', 'monday'], ['Monday'], ['someday'], 'monday']) {
    assert.equal(isTaken({ step_weekdays }), false, JSON.stringify(step_weekdays));
  }
});

test('every field is named, and the instants and the offset are ones there can be', () => {
  for (const field of Object.keys(SCHEDULE)) {
    assert.equal(isTaken({ [field]: undefined }), false, field);
  }
  const before_2000_ms = Date.UTC(2000, 0, 1) - 1;
  assert.equal(isTaken({ set_at_ms: before_2000_ms }), false);
  assert.equal(isTaken({ updated_at_ms: before_2000_ms }), false);
  assert.equal(isTaken({ utc_offset_mins: 14 * 60 + 1 }), false);
  assert.equal(isTaken({ is_paused: 0 }), false);
});
