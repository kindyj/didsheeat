import assert from 'node:assert/strict';
import { test } from 'node:test';

import { movedWhen, readWhen, whenAt } from './when.ts';

const utc = () => 0;
const at = (iso: string) => Date.parse(iso);
const START = at('2026-01-02T03:10:40Z');

test('a time that was not touched keeps its seconds', () => {
  assert.equal(readWhen(whenAt(START, utc), utc), START);
});

for (const [typed, expected] of [
  ['3:10 am', '03:10'],
  ['3:10PM', '15:10'],
  [' 3 pm ', '15:00'],
  ['310 p.m.', '15:10'],
  ['12:05 am', '00:05'],
  ['12:05 pm', '12:05'],
  ['15:10', '15:10'],
  ['03:10', '03:10'],
  ['0:10', '00:10'],
] as const) {
  test(`"${typed}" is read as ${expected}`, () => {
    const when = { ...whenAt(START + 60_000, utc), time_text: typed };
    assert.equal(readWhen(when, utc), at(`2026-01-02T${expected}:00Z`));
  });
}

for (const typed of ['', '3:10', '12:30', '25:00', '13:00 pm', '0:10 am', '3:75 am', 'noon']) {
  test(`"${typed}" is not taken for a time`, () => {
    assert.equal(readWhen({ ...whenAt(START, utc), time_text: typed }, utc), undefined);
  });
}

test('the day can be changed on its own', () => {
  const when = whenAt(START, utc);
  const day_before = { ...when, day_number: when.day_number - 1 };
  assert.equal(readWhen(day_before, utc), at('2026-01-01T03:10Z'));
});

test('moving by minutes goes over midnight', () => {
  const when = movedWhen(whenAt(at('2026-01-02T00:03Z'), utc), -5, utc);
  assert.equal(when.time_text, '11:58 pm');
  assert.equal(readWhen(when, utc), at('2026-01-01T23:58Z'));
});

test('moving a time that cannot be read leaves it to be corrected', () => {
  const when = { ...whenAt(START, utc), time_text: 'noon' };
  assert.deepEqual(movedWhen(when, -5, utc), when);
});
