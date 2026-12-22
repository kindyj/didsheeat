import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dayTotals, dayTotalsText, describeFeeding } from './feeding-words.ts';
import { bottleFeeding, breastFeeding } from '../testing/index.ts';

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
