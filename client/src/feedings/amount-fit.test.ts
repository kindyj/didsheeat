import assert from 'node:assert/strict';
import { test } from 'node:test';

import { amountFit } from './amount-fit.ts';

test('amounts that fit stay side by side at their full size', () => {
  assert.deepEqual(amountFit({ widest: 146, half: 147, whole: 320 }), {
    is_stacked: false,
    scale: 1,
  });
});

test('an amount measured as just as wide as its place is set smaller, as widths are rounded', () => {
  assert.ok(amountFit({ widest: 140, half: 140, whole: 300 }).scale < 1);
});

test('amounts a little too wide for half the row are set smaller', () => {
  const { is_stacked, scale } = amountFit({ widest: 159, half: 120, whole: 280 });
  assert.equal(is_stacked, false);
  assert.equal(scale, 0.75);
});

test('amounts far too wide for half the row go one above the other', () => {
  const at = (widest: number) => amountFit({ widest, half: 100, whole: 240 });
  assert.equal(at(149).is_stacked, false);
  assert.deepEqual(at(150), { is_stacked: true, scale: 1 });
  assert.deepEqual(at(479), { is_stacked: true, scale: 0.5 });
});
