import assert from 'node:assert/strict';
import { test } from 'node:test';

import { babyWriteSchema } from './index.ts';

const BABY = { name: 'Test Baby', date_of_birth: null, updated_at_ms: Date.UTC(2000, 0, 1) };

test('a baby has a trimmed name, and a date of birth that may be unknown', () => {
  assert.deepEqual(babyWriteSchema.parse({ ...BABY, name: ' Test Baby ' }), BABY);
  const dated = { ...BABY, date_of_birth: '2026-01-31' };
  assert.deepEqual(babyWriteSchema.parse(dated), dated);
});

test('a baby needs a name of printable characters, and a date of birth that exists', () => {
  assert.equal(babyWriteSchema.safeParse({ ...BABY, name: ' ' }).success, false);
  for (const name of ['a\u0000b', 'a\u001bb']) {
    assert.equal(babyWriteSchema.safeParse({ ...BABY, name }).success, false);
  }
  assert.equal(babyWriteSchema.safeParse({ ...BABY, date_of_birth: '2026-02-30' }).success, false);
});

test('a date of birth left out is refused, because the write would erase the old one', () => {
  const { name, updated_at_ms } = BABY;
  assert.equal(babyWriteSchema.safeParse({ name, updated_at_ms }).success, false);
});
