import assert from 'node:assert/strict';
import { test } from 'node:test';

import { entryRangeQuerySchema, feedingWriteSchema, idPathSchema } from './index.ts';

const BABY_ID = '11111111-1111-4111-8111-111111111111';
const START_OF_2000_MS = Date.UTC(2000, 0, 1);
const EVERY = {
  baby_id: BABY_ID,
  occurred_at_ms: START_OF_2000_MS,
  utc_offset_mins: -300,
  note: null,
  updated_at_ms: START_OF_2000_MS,
};
const BREAST = { ...EVERY, method: 'breast', side: 'left', duration_secs: 600 };
const BOTTLE = {
  ...EVERY,
  method: 'bottle',
  contents: 'breast_milk',
  volume_ml: 90,
  is_from_freezer: true,
};

const ACCEPTED = {
  'the left breast': BREAST,
  'both breasts': { ...BREAST, side: 'both' },
  'breast milk from the freezer': BOTTLE,
  'fortified breast milk from the freezer': { ...BOTTLE, contents: 'fortified_breast_milk' },
  'fresh fortified breast milk': {
    ...BOTTLE,
    contents: 'fortified_breast_milk',
    is_from_freezer: false,
  },
  formula: { ...BOTTLE, contents: 'formula', is_from_freezer: false },
  'as long as a day': { ...BREAST, duration_secs: 86_400 },
  'as much as two litres': { ...BOTTLE, volume_ml: 2000 },
  'the furthest offsets': { ...BREAST, utc_offset_mins: 840 },
  'the furthest offset behind UTC': { ...BREAST, utc_offset_mins: -720 },
};
for (const [name, feeding] of Object.entries(ACCEPTED)) {
  test(`a feeding may be ${name}`, () => {
    assert.deepEqual(feedingWriteSchema.parse(feeding), feeding);
  });
}

const REFUSED = {
  'formula from the freezer': { ...BOTTLE, contents: 'formula' },
  'contents nobody has heard of': { ...BOTTLE, contents: 'juice' },
  'an empty bottle': { ...BOTTLE, volume_ml: 0 },
  'part of a millilitre': { ...BOTTLE, volume_ml: 90.5 },
  'more than two litres': { ...BOTTLE, volume_ml: 2001 },
  'part of a second': { ...BREAST, duration_secs: 1.5 },
  'longer than a day': { ...BREAST, duration_secs: 86_401 },
  'before the year 2000': { ...BREAST, occurred_at_ms: START_OF_2000_MS - 1 },
  'a negative duration': { ...BREAST, duration_secs: -1 },
  'a breast feeding with no side': { ...BREAST, side: undefined },
  'an offset no place has': { ...BREAST, utc_offset_mins: 841 },
  'an offset further behind UTC than any place': { ...BREAST, utc_offset_mins: -721 },
  'a blank note': { ...BREAST, note: ' ' },
  'a note with a null character': { ...BREAST, note: 'a\u0000b' },
  'a note with an escape character': { ...BREAST, note: 'a\u001bb' },
  'a note left out, which would erase the old one': { ...BREAST, note: undefined },
};
for (const [name, feeding] of Object.entries(REFUSED)) {
  test(`a feeding may not be ${name}`, () => {
    assert.equal(feedingWriteSchema.safeParse(feeding).success, false);
  });
}

test('an id in capitals is the same id', () => {
  const id = 'abcdefab-1111-4111-8111-111111111111';
  assert.deepEqual(idPathSchema.parse({ id: id.toUpperCase() }), { id });
});

test('a range is read from text, and blank or partial numbers are refused', () => {
  const query = { baby_id: BABY_ID, from_ms: '0', until_ms: '1500' };
  assert.deepEqual(entryRangeQuerySchema.parse(query), {
    baby_id: BABY_ID,
    from_ms: 0,
    until_ms: 1500,
  });
  for (const from_ms of ['', '-1', '1.5', '1e3', undefined]) {
    assert.equal(entryRangeQuerySchema.safeParse({ ...query, from_ms }).success, false);
  }
});
