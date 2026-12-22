import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  agoText,
  dayTotals,
  dayTotalsText,
  describeFeeding,
  durationText,
  readDuration,
  stopwatchText,
} from './feeding-words.ts';
import { bottleFeeding, breastFeeding } from '../testing/index.ts';

const MINUTE_MS = 60_000;

test('how long ago is said in hours and minutes', () => {
  const now_ms = Date.parse('2026-01-02T03:00Z');
  const ago = (minutes: number) => agoText(now_ms - minutes * MINUTE_MS, now_ms);
  assert.equal(ago(0.9), 'just now');
  assert.equal(ago(1), '1 min ago');
  assert.equal(ago(59.9), '59 min ago');
  assert.equal(ago(60), '1 h ago');
  assert.equal(ago(130), '2 h 10 min ago');
  assert.equal(ago(24 * 60), '1 day ago');
  assert.equal(ago(50 * 60), '2 days 2 h ago');
});

test('a feeding dated ahead by another device’s clock is just now', () => {
  assert.equal(agoText(10 * MINUTE_MS, 0), 'just now');
});

test('a running timer counts seconds, and never below nothing', () => {
  assert.equal(stopwatchText(0, 65_900), '1:05');
  assert.equal(stopwatchText(0, 3_605_000), '1:00:05');
  assert.equal(stopwatchText(5000, 0), '0:00');
});

test('a duration is said to the minute', () => {
  assert.equal(durationText(20), 'under a minute');
  assert.equal(durationText(754), '13 min');
  assert.equal(durationText(3600), '1 h');
  assert.equal(durationText(4500), '1 h 15 min');
});

test('a duration is typed in minutes, up to a day', () => {
  assert.equal(readDuration('12'), 720);
  assert.equal(readDuration('1.5'), 90);
  assert.equal(readDuration('1440'), 86_400);
  for (const typed of ['', '0', '1441', '-1', 'ten']) assert.equal(readDuration(typed), undefined);
});

test('a feeding is described by its side, or by what was in the bottle', () => {
  assert.equal(
    describeFeeding(breastFeeding({ side: 'left', duration_secs: 720 }), 'us'),
    'Left side, 12 min',
  );
  assert.equal(
    describeFeeding(breastFeeding({ side: 'both', duration_secs: 720 }), 'us'),
    'Both sides, 12 min',
  );
  assert.equal(describeFeeding(bottleFeeding({ volume_ml: 118 }), 'us'), '4 oz of formula');
  assert.equal(
    describeFeeding(
      bottleFeeding({ contents: 'breast_milk', is_from_freezer: true, volume_ml: 90 }),
      'metric',
    ),
    '90 ml of breast milk, from the freezer',
  );
});

test('a day adds up its feedings and what the bottles held', () => {
  const feedings = [
    breastFeeding({}),
    bottleFeeding({ volume_ml: 118 }),
    bottleFeeding({ volume_ml: 90 }),
  ];
  assert.deepEqual(dayTotals(feedings), { feeding_count: 3, volume_ml: 208 });
  assert.deepEqual(dayTotals([]), { feeding_count: 0, volume_ml: 0 });
});

test('one bottle’s amount is its day’s total, and several add up to a tenth of an ounce', () => {
  // 3.25, 4.25 and 4.75 ounces.
  const [first, second, third] = [96, 126, 140].map((volume_ml) => bottleFeeding({ volume_ml }));
  assert.ok(first && second && third);
  assert.equal(dayTotalsText([], 'us'), 'No feedings');
  assert.equal(dayTotalsText([breastFeeding({})], 'us'), '1 feeding');
  assert.equal(dayTotalsText([breastFeeding({}), first], 'us'), '2 feedings, 3.25 oz from bottles');
  assert.equal(dayTotalsText([second, third], 'us'), '2 feedings, 9 oz from bottles');
  assert.equal(dayTotalsText([first, second, third], 'us'), '3 feedings, 12.2 oz from bottles');
  assert.equal(dayTotalsText([second, third], 'metric'), '2 feedings, 266 ml from bottles');
});
