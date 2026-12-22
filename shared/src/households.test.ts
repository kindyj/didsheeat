import assert from 'node:assert/strict';
import { test } from 'node:test';

import { acceptInvitationRequestSchema, householdChangeSchema } from './index.ts';

test('a household shows metric or US units, and nothing else', () => {
  for (const display_units of ['metric', 'us']) {
    assert.deepEqual(householdChangeSchema.parse({ display_units }), { display_units });
  }
  assert.equal(householdChangeSchema.safeParse({ display_units: 'imperial' }).success, false);
  assert.equal(householdChangeSchema.safeParse({}).success, false);
});

test('accepting an invitation does not confirm a deletion unless it says so', () => {
  assert.deepEqual(acceptInvitationRequestSchema.parse({ token: 'abc' }), {
    token: 'abc',
    is_household_deletion_confirmed: false,
  });
});
