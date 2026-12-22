import assert from 'node:assert/strict';
import { test } from 'node:test';

import { pumpingWriteSchema } from './index.ts';

const START_OF_2000_MS = Date.UTC(2000, 0, 1);
const PUMPING = {
  occurred_at_ms: START_OF_2000_MS,
  utc_offset_mins: -300,
  note: null,
  updated_at_ms: START_OF_2000_MS,
  left_volume_ml: 80,
  right_volume_ml: 70,
  frozen_volume_ml: null,
  duration_secs: 1200,
};

const ACCEPTED = {
  'from both sides': PUMPING,
  'frozen in full': { ...PUMPING, frozen_volume_ml: 150 },
  'from one side': { ...PUMPING, right_volume_ml: 0 },
  'not measured': { ...PUMPING, left_volume_ml: null, right_volume_ml: null },
  'two litres from each side, as long as a day': {
    ...PUMPING,
    left_volume_ml: 2000,
    right_volume_ml: 2000,
    duration_secs: 86_400,
  },
};
for (const [name, pumping] of Object.entries(ACCEPTED)) {
  test(`a pumping may be ${name}`, () => {
    assert.deepEqual(pumpingWriteSchema.parse(pumping), pumping);
  });
}

const REFUSED = {
  'frozen beyond what was pumped': { ...PUMPING, frozen_volume_ml: 151 },
  'frozen without being measured': {
    ...PUMPING,
    left_volume_ml: null,
    right_volume_ml: null,
    frozen_volume_ml: 1,
  },
  'frozen by nothing': { ...PUMPING, frozen_volume_ml: 0 },
  'more than two litres from a side': { ...PUMPING, left_volume_ml: 2001 },
  'less than nothing': { ...PUMPING, right_volume_ml: -1 },
  'part of a millilitre': { ...PUMPING, left_volume_ml: 80.5 },
  'longer than a day': { ...PUMPING, duration_secs: 86_401 },
  'dated before the year 2000': { ...PUMPING, occurred_at_ms: START_OF_2000_MS - 1 },
  'given a note of two lines': { ...PUMPING, note: 'a\nb' },
  'sent without its note, which would erase the old one': { ...PUMPING, note: undefined },
};
for (const [name, pumping] of Object.entries(REFUSED)) {
  test(`a pumping may not be ${name}`, () => {
    assert.equal(pumpingWriteSchema.safeParse(pumping).success, false);
  });
}
