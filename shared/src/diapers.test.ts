import assert from 'node:assert/strict';
import { test } from 'node:test';

import { diaperWriteSchema } from './index.ts';

const START_OF_2000_MS = Date.UTC(2000, 0, 1);
const DIAPER = {
  baby_id: '11111111-1111-4111-8111-111111111111',
  occurred_at_ms: START_OF_2000_MS,
  utc_offset_mins: -300,
  note: null,
  updated_at_ms: START_OF_2000_MS,
  is_wet: true,
  is_dirty: false,
};

const ACCEPTED = {
  wet: DIAPER,
  dirty: { ...DIAPER, is_wet: false, is_dirty: true },
  both: { ...DIAPER, is_dirty: true },
};
for (const [name, diaper] of Object.entries(ACCEPTED)) {
  test(`a diaper may be ${name}`, () => {
    assert.deepEqual(diaperWriteSchema.parse(diaper), diaper);
  });
}

const REFUSED = {
  'neither wet nor dirty': { ...DIAPER, is_wet: false },
  'only half described': { ...DIAPER, is_dirty: undefined },
  'dated before the year 2000': { ...DIAPER, occurred_at_ms: START_OF_2000_MS - 1 },
  'given a note of two lines': { ...DIAPER, note: 'a\nb' },
  'sent without its note, which would erase the old one': { ...DIAPER, note: undefined },
};
for (const [name, diaper] of Object.entries(REFUSED)) {
  test(`a diaper may not be ${name}`, () => {
    assert.equal(diaperWriteSchema.safeParse(diaper).success, false);
  });
}
