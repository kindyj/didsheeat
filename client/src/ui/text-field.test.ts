import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createElement } from 'react';

import { SignInScreen } from '../auth/index.ts';
import { BabyScreen } from '../babies/index.ts';
import { LogBottleScreen } from '../feedings/index.ts';
import { openScreen, ouncesStorage, smallServer } from '../testing/index.ts';
import { LogWeighInScreen } from '../weigh-ins/index.ts';

for (const [screen_name, screen, labels] of [
  ['a baby', BabyScreen, ['Name', 'Date of birth (optional)', 'Due date (optional)']],
  ['a bottle', LogBottleScreen, ['Note (optional)', 'Amount in oz', 'Time']],
  ['a weigh-in', LogWeighInScreen, ['Note (optional)', 'Pounds', 'Ounces']],
] as const) {
  test(`autofill is off in the fields about ${screen_name}`, async () => {
    const opening = { token: 'token-1', server: smallServer(), storage: ouncesStorage() };
    const { field } = await openScreen(createElement(screen), opening);
    for (const label of labels) assert.equal(field(label).autoComplete, 'off', label);
  });
}

test('autofill is on in the fields for signing in', async () => {
  const { field } = await openScreen(createElement(SignInScreen));
  assert.equal(field('Email address').autoComplete, 'email');
  assert.equal(field('Password').autoComplete, 'current-password');
});
