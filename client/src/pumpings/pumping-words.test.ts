import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ShownError } from '../ui/index.ts';
import { pumping } from '../testing/index.ts';
import { dayPumpingsText, describePumping, frozenNumber, readFrozen } from './pumping-words.ts';

test('a pumping is described by its amount, its sides, its duration and what was frozen', () => {
  const describe = (changed: Parameters<typeof pumping>[0]) =>
    describePumping(pumping(changed), 'us');
  assert.equal(describe({}), 'Pumped for 15 min, not measured');
  assert.equal(
    describe({ left_volume_ml: 96, right_volume_ml: 89, frozen_volume_ml: 59 }),
    'Pumped 6.3 oz in 15 min: left 3.25 oz, right 3 oz, 2 oz frozen',
  );
  assert.equal(
    describe({ left_volume_ml: 96, frozen_volume_ml: 96 }),
    'Pumped 3.25 oz in 15 min: left 3.25 oz, all frozen',
  );
  assert.equal(
    describe({ left_volume_ml: 0, right_volume_ml: 0, duration_secs: 10 }),
    'Pumped 0 oz in under a minute: left 0 oz, right 0 oz',
  );
});

test('a day adds up its pumpings, and says when one was not measured', () => {
  const measured = pumping({ left_volume_ml: 59, right_volume_ml: 59 });
  assert.equal(dayPumpingsText([], 'us'), 'No pumpings');
  assert.equal(dayPumpingsText([pumping({})], 'us'), '1 pumping, not measured');
  assert.equal(dayPumpingsText([measured], 'us'), '1 pumping, 4 oz');
  assert.equal(dayPumpingsText([measured, measured], 'us'), '2 pumpings, 8 oz');
  assert.equal(dayPumpingsText([measured, pumping({})], 'us'), '2 pumpings, 4 oz, 1 not measured');
});

test('freezing all of it is taken, though each side was rounded to a millilitre', () => {
  // 1.5 ounces is 44 ml, and 3 ounces is 89.
  assert.equal(readFrozen('3', [44, 44], 'us'), 88);
  assert.equal(readFrozen('2', [44, 44], 'us'), 59);
  assert.throws(() => readFrozen('3.1', [44, 44], 'us'), ShownError);
  assert.throws(() => readFrozen('89', [44, 44], 'metric'), ShownError);
  assert.throws(() => readFrozen('some', [44, 44], 'us'), ShownError);
  for (const typed of ['', ' ', '0']) assert.equal(readFrozen(typed, [44, 44], 'us'), null);
});

test('all of any two amounts is shown in a way that is read back as all of it', () => {
  for (let left_ml = 0; left_ml <= 250; left_ml += 1) {
    for (let right_ml = left_ml === 0 ? 1 : 0; right_ml <= 250; right_ml += 1) {
      const sides_ml = [left_ml, right_ml];
      const shown = frozenNumber(left_ml + right_ml, sides_ml, 'us');
      assert.equal(readFrozen(shown, sides_ml, 'us'), left_ml + right_ml);
    }
  }
});

test('any two amounts typed to a quarter or a tenth of an ounce can be frozen whole', () => {
  const ml = (ounces: number) => Math.round(ounces * 29.5735295625);
  for (const parts_per_ounce of [4, 10]) {
    for (let left = 1; left <= 8 * parts_per_ounce; left += 1) {
      for (let right = 1; right <= 8 * parts_per_ounce; right += 1) {
        const sides_ml = [ml(left / parts_per_ounce), ml(right / parts_per_ounce)];
        const typed = String((left + right) / parts_per_ounce);
        assert.doesNotThrow(() => readFrozen(typed, sides_ml, 'us'), `${typed} oz`);
      }
    }
  }
});
