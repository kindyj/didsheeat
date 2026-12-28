import assert from 'node:assert/strict';
import { test } from 'node:test';

import { comparedAge } from './compared-age.ts';

const DATE_OF_BIRTH = '2026-01-01';
const dayNumber = (day: string) => Date.parse(day) / (24 * 60 * 60 * 1000);

const ageOn = (weighed_on: string, due_date: string | null) =>
  comparedAge({ day_number: dayNumber(weighed_on), date_of_birth: DATE_OF_BIRTH, due_date });

test('without a due date, or with one on or before the birth, the age is since birth', () => {
  for (const due_date of [null, '2025-12-20', DATE_OF_BIRTH]) {
    assert.deepEqual(ageOn('2026-03-12', due_date), { age_days: 70, is_age_corrected: false });
  }
});

test('a baby born 6 weeks early and weighed at 10 weeks is 4 weeks by corrected age', () => {
  assert.deepEqual(ageOn('2026-03-12', '2026-02-12'), { age_days: 28, is_age_corrected: true });
});

test('a baby born before 37 weeks is corrected, and one born at 37 weeks is not', () => {
  // A due date is at 40 weeks, so 37 weeks is 21 days before it.
  assert.deepEqual(ageOn('2026-03-12', '2026-01-22'), { age_days: 70, is_age_corrected: false });
  assert.deepEqual(ageOn('2026-03-12', '2026-01-23'), { age_days: 48, is_age_corrected: true });
});

test('there is no age to compare before the due date, and there is on it', () => {
  assert.equal(ageOn('2026-02-11', '2026-02-12'), null);
  assert.deepEqual(ageOn('2026-02-12', '2026-02-12'), { age_days: 0, is_age_corrected: true });
});

test('a baby born early goes by corrected age to 24 months of it, then by the age since birth', () => {
  // The first birthday changes nothing.
  assert.deepEqual(ageOn('2027-01-01', '2026-02-12'), { age_days: 323, is_age_corrected: true });
  // 731 days is 24 months in WHO's tables, and the birth was 42 days before the due date.
  assert.deepEqual(ageOn('2028-02-12', '2026-02-12'), { age_days: 730, is_age_corrected: true });
  assert.deepEqual(ageOn('2028-02-13', '2026-02-12'), { age_days: 773, is_age_corrected: false });
});
