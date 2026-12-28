import assert from 'node:assert/strict';
import { test } from 'node:test';

import { NO_WEIGHT, readDifference, readWeight, typedWeight, weightText } from './weight.ts';

const inPounds = (pounds: string, ounces: string) => ({ ...NO_WEIGHT, pounds, ounces });
const inKilograms = (kilograms: string) => ({ ...NO_WEIGHT, kilograms });

test('pounds and ounces are stored as whole grams', () => {
  assert.equal(readWeight(inPounds('7', '8'), 'us'), 3402);
  assert.equal(readWeight(inPounds(' 7 ', '8,5'), 'us'), 3416);
  assert.equal(readWeight(inPounds('8', ''), 'us'), 3629);
  assert.equal(readWeight(inPounds('', '15.5'), 'us'), 439);
});

test('kilograms are stored to the gram', () => {
  assert.equal(readWeight(inKilograms('3.45'), 'metric'), 3450);
  assert.equal(readWeight(inKilograms('3,456'), 'metric'), 3456);
});

test('what is not a weight, or one no baby has, is refused', () => {
  for (const [pounds, ounces] of [
    ['', ''],
    ['7.5', ''],
    ['7', '16'],
    ['seven', '8'],
    ['7', 'eight'],
    ['0', '7'],
    ['111', '0'],
  ] as const) {
    assert.equal(readWeight(inPounds(pounds, ounces), 'us'), undefined, `${pounds} lb ${ounces}`);
  }
  for (const kilograms of ['', '0.1', '51', '3450', '-3']) {
    assert.equal(readWeight(inKilograms(kilograms), 'metric'), undefined, kilograms);
  }
});

test('the difference of two readings is a weight, rounded once', () => {
  assert.equal(readDifference({ together: '75.3', alone: '71.2' }, 'metric'), 4100);
  assert.equal(readDifference({ together: ' 75,35 ', alone: '71.2' }, 'metric'), 4150);
  assert.equal(readDifference({ together: '163.4', alone: '155.2' }, 'us'), 3719);
  // Each reading rounded to a gram alone would come to 3628.
  assert.equal(readDifference({ together: '8.2', alone: '0.2' }, 'us'), 3629);
});

test('a reading may be far more than a baby weighs, and the difference may not', () => {
  assert.equal(readDifference({ together: '204', alone: '200' }, 'metric'), 4000);
  for (const [together, alone] of [
    ['', ''],
    ['75', ''],
    ['', '71'],
    ['75', 'seventy'],
    // Within a baby's weight, so only the reading of nothing refuses it.
    ['4.1', '0'],
    ['71', '71'],
    ['71', '75'],
    ['71.1', '71'],
    ['121.1', '71'],
  ] as const) {
    assert.equal(readDifference({ together, alone }, 'metric'), undefined, `${together}, ${alone}`);
  }
});

test('every quarter and every tenth of an ounce is shown as it was typed', () => {
  for (const parts_per_ounce of [4, 10]) {
    for (let pounds = 1; pounds < 110; pounds += 1) {
      for (let part = 0; part < 16 * parts_per_ounce; part += 1) {
        const typed = inPounds(String(pounds), String(part / parts_per_ounce));
        assert.deepEqual(typedWeight(readWeight(typed, 'us') ?? 0, 'us'), typed);
      }
    }
  }
});

test('every stored weight survives being shown and saved again, and never shows 16 ounces', () => {
  for (let weight_grams = 200; weight_grams <= 50_000; weight_grams += 1) {
    const shown = typedWeight(weight_grams, 'us');
    assert.ok(Number(shown.ounces) < 16);
    assert.equal(readWeight(shown, 'us'), weight_grams);
    assert.equal(readWeight(typedWeight(weight_grams, 'metric'), 'metric'), weight_grams);
  }
});

test('a weight is written with its units', () => {
  assert.equal(weightText(3416, 'us'), '7 lb 8.5 oz');
  assert.equal(weightText(3629, 'us'), '8 lb 0 oz');
  assert.equal(weightText(439, 'us'), '15.5 oz');
  assert.equal(weightText(3450, 'metric'), '3.45 kg');
});
