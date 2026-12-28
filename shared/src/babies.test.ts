import assert from 'node:assert/strict';
import { test } from 'node:test';

import { babyOrMarkerSchema, babyWriteSchema } from './index.ts';

const BABY = {
  due_date: null,
  name: 'Test Baby',
  date_of_birth: null,
  sex: null,
  updated_at_ms: Date.UTC(2000, 0, 1),
};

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
  assert.equal(babyWriteSchema.safeParse({ ...BABY, date_of_birth: undefined }).success, false);
});

test('a due date may be unknown, is a day that exists, and is refused when left out', () => {
  const due = { ...BABY, due_date: '2026-03-14' };
  assert.deepEqual(babyWriteSchema.parse(due), due);
  for (const due_date of ['2026-02-30', '', undefined]) {
    assert.equal(babyWriteSchema.safeParse({ ...BABY, due_date }).success, false);
  }
});

test('a baby’s sex is female, male or not said, and is refused when left out', () => {
  for (const sex of ['female', 'male', null]) {
    assert.deepEqual(babyWriteSchema.parse({ ...BABY, sex }), { ...BABY, sex });
  }
  for (const sex of ['', 'girl', undefined]) {
    assert.equal(babyWriteSchema.safeParse({ ...BABY, sex }).success, false);
  }
});

test('what is kept of a baby is the baby, or a marker that holds nothing of it', () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const baby = { ...BABY, id, is_deleted: false };
  assert.deepEqual(babyOrMarkerSchema.parse(baby), baby);
  const { updated_at_ms } = BABY;
  assert.deepEqual(babyOrMarkerSchema.parse({ ...baby, is_deleted: true }), {
    id,
    is_deleted: true,
    updated_at_ms,
  });
  assert.equal(babyOrMarkerSchema.safeParse({ id, updated_at_ms }).success, false);
});
