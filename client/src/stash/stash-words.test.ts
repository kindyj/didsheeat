import assert from 'node:assert/strict';
import { test } from 'node:test';

import { amountWords, daysLeftWords } from './stash-words.ts';

const STASH = { volume_ml: 1200, used_volume_ml: 700, has_enough_history: true };

test('the amount is in the units chosen, and is not known when it is below zero', () => {
  assert.equal(amountWords(STASH, 'metric').label, '1200 ml');
  assert.equal(amountWords(STASH, 'us').label, '40.6 oz');
  assert.equal(amountWords({ ...STASH, volume_ml: 0 }, 'metric').label, 'None');
  const below = amountWords({ ...STASH, volume_ml: -90 }, 'metric');
  assert.equal(below.label, 'Amount not known');
  assert.match(below.detail, /^90 ml more came out of the freezer than was recorded going in/);
});

test('the days are whole, rounded down, beside the daily use they go by', () => {
  const labelAt = (volume_ml: number) => daysLeftWords({ ...STASH, volume_ml }, 'metric')?.label;
  assert.equal(labelAt(1200), 'Lasts about 12 days');
  assert.equal(labelAt(1299), 'Lasts about 12 days');
  assert.equal(labelAt(100), 'Lasts about 1 day');
  assert.equal(labelAt(99), 'Lasts less than a day');
  assert.match(daysLeftWords(STASH, 'metric')?.detail ?? '', /^At 100 ml a day/);
  assert.match(daysLeftWords(STASH, 'us')?.detail ?? '', /^At 3.4 oz a day/);
});

test('it says why there is no number of days, and nothing when there is no milk', () => {
  const words = (changed: object) => daysLeftWords({ ...STASH, ...changed }, 'metric');
  assert.match(words({ has_enough_history: false })?.label ?? '', /^Too little history/);
  assert.match(words({ used_volume_ml: 0 })?.detail ?? '', /^Nothing came out of the freezer/);
  for (const volume_ml of [0, -90]) assert.equal(words({ volume_ml }), undefined);
});
