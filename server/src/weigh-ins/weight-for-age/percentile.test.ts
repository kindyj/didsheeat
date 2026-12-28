import assert from 'node:assert/strict';
import { test } from 'node:test';

import { weightPercentile, weightZScore } from './percentile.ts';

/**
 * Weights the World Health Organization publishes for the 3rd, 50th and 97th percentile, in kg, from
 * its expanded tables of weight-for-age, read 2026-12-27:
 * https://www.who.int/tools/child-growth-standards/standards/weight-for-age
 */
const PUBLISHED_WEIGHTS = [
  { sex: 'male', age_days: 0, weights_kg: [2.507, 3.346, 4.35] },
  { sex: 'male', age_days: 100, weights_kg: [5.262, 6.57, 8.138] },
  { sex: 'male', age_days: 500, weights_kg: [8.614, 10.613, 13.057] },
  { sex: 'male', age_days: 1826, weights_kg: [14.287, 18.335, 23.761] },
  { sex: 'female', age_days: 0, weights_kg: [2.44, 3.232, 4.166] },
  { sex: 'female', age_days: 100, weights_kg: [4.754, 6.023, 7.62] },
  { sex: 'female', age_days: 500, weights_kg: [7.908, 9.902, 12.568] },
  { sex: 'female', age_days: 1826, weights_kg: [13.964, 18.218, 24.429] },
] as const;

for (const { sex, age_days, weights_kg } of PUBLISHED_WEIGHTS) {
  test(`the percentiles published for a ${sex} baby at ${age_days} days are the ones worked out`, () => {
    for (const [index, percentile] of [3, 50, 97].entries()) {
      const weight_grams = Math.round((weights_kg[index] ?? 0) * 1000);
      const worked_out = weightPercentile({ sex, age_days, weight_grams });
      // A published weight is rounded to a gram.
      assert.ok(Math.abs((worked_out ?? NaN) - percentile) <= 0.1, `${worked_out}`);
    }
  });
}

/**
 * Z-scores printed in the README and asserted in `test-zscore-weight-for-age.R` of
 * https://github.com/WorldHealthOrganization/anthro, read 2026-12-27.
 */
const PUBLISHED_Z_SCORES = [
  { sex: 'male', age_days: 1001, weight_grams: 18_000, z_score: 2.2 },
  { sex: 'female', age_days: 1000, weight_grams: 15_000, z_score: 0.95 },
  { sex: 'male', age_days: 1010, weight_grams: 10_000, z_score: -2.76 },
  { sex: 'male', age_days: 1000, weight_grams: 15_000, z_score: 0.69 },
  { sex: 'female', age_days: 1522, weight_grams: 17_000, z_score: 0.24 },
] as const;

test('the z-scores the World Health Organization works out are the same here', () => {
  for (const { z_score, ...weighed } of PUBLISHED_Z_SCORES) {
    assert.equal(weightZScore(weighed)?.toFixed(2), z_score.toFixed(2));
  }
});

test('there is no percentile before birth or past the last day of the table', () => {
  for (const sex of ['male', 'female'] as const) {
    assert.equal(weightPercentile({ sex, age_days: -1, weight_grams: 3500 }), null);
    assert.equal(weightPercentile({ sex, age_days: 1827, weight_grams: 18_000 }), null);
  }
});

test('every day has numbers, and every weight that can be stored has a percentile', () => {
  for (const sex of ['male', 'female'] as const) {
    for (let age_days = 0; age_days <= 1826; age_days += 1) {
      const percentiles = [200, 3000, 10_000, 50_000].map((weight_grams) =>
        weightPercentile({ sex, age_days, weight_grams }),
      );
      for (const percentile of percentiles) {
        assert.ok(percentile !== null && percentile >= 0 && percentile <= 100, `${age_days}`);
      }
      assert.deepEqual(
        percentiles,
        [...percentiles].sort((one, other) => Number(one) - Number(other)),
      );
    }
  }
});
