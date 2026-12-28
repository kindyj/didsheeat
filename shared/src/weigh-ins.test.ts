import assert from 'node:assert/strict';
import { test } from 'node:test';

import { weighInWriteSchema } from './index.ts';

const START_OF_2000_MS = Date.UTC(2000, 0, 1);
const WEIGH_IN = {
  baby_id: '11111111-1111-4111-8111-111111111111',
  occurred_at_ms: START_OF_2000_MS,
  utc_offset_mins: -300,
  note: null,
  updated_at_ms: START_OF_2000_MS,
  weight_grams: 4200,
  is_clothed: false,
};

const ACCEPTED = {
  'an ordinary weight': WEIGH_IN,
  'of a clothed baby': { ...WEIGH_IN, is_clothed: true },
  'of a baby nobody said was clothed or unclothed': { ...WEIGH_IN, is_clothed: null },
  'as little as 200 grams': { ...WEIGH_IN, weight_grams: 200 },
  'as much as 50 kilograms': { ...WEIGH_IN, weight_grams: 50_000 },
};
for (const [name, weigh_in] of Object.entries(ACCEPTED)) {
  test(`a weigh-in may be ${name}`, () => {
    assert.deepEqual(weighInWriteSchema.parse(weigh_in), weigh_in);
  });
}

const REFUSED = {
  'less than 200 grams': { ...WEIGH_IN, weight_grams: 199 },
  'more than 50 kilograms': { ...WEIGH_IN, weight_grams: 50_001 },
  'part of a gram': { ...WEIGH_IN, weight_grams: 4200.5 },
  'dated before the year 2000': { ...WEIGH_IN, occurred_at_ms: START_OF_2000_MS - 1 },
  'given a note of two lines': { ...WEIGH_IN, note: 'a\nb' },
  'sent without its note, which would erase the old one': { ...WEIGH_IN, note: undefined },
  'sent without whether the baby was clothed, which would erase it': {
    ...WEIGH_IN,
    is_clothed: undefined,
  },
};
for (const [name, weigh_in] of Object.entries(REFUSED)) {
  test(`a weigh-in may not be ${name}`, () => {
    assert.equal(weighInWriteSchema.safeParse(weigh_in).success, false);
  });
}
