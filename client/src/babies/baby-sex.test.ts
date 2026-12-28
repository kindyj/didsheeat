import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createElement } from 'react';

import { BABY, openScreen, smallBrowser, smallServer } from '../testing/index.ts';
import { BabyScreen } from './index.ts';

const screen = createElement(BabyScreen);

test('a baby is added with the sex chosen, or with none', async () => {
  for (const [label, sex] of [
    ['Female', 'female'],
    ['Male', 'male'],
    [undefined, null],
  ] as const) {
    const server = smallServer({ babies: [] });
    const { type, press, button } = await openScreen(screen, { token: 'token-1', server });
    assert.equal(button('Not said')['aria-checked'], true);
    await type('Name', 'Mockling');
    if (label) await press(label);
    await press('Add baby');
    assert.equal(server.kept.babies[0]?.sex, sex);
  }
});

test('the sex of a baby is shown in its form, and can be taken away', async () => {
  const server = smallServer({ babies: [{ ...BABY, sex: 'male' }] });
  const { press, button, catchUp } = await openScreen(screen, {
    token: 'token-1',
    server,
    browser: smallBrowser(`/baby?id=${BABY.id}`),
  });
  await catchUp();
  assert.equal(button('Male')['aria-checked'], true);
  await press('Not said');
  await press('Save changes');
  assert.equal(server.kept.babies[0]?.sex, null);
});

test('the keyboard does not save a baby before the sex below the fields can be chosen', async () => {
  const server = smallServer({ babies: [] });
  const { type, field } = await openScreen(screen, { token: 'token-1', server });
  await type('Name', 'Mockling');
  assert.equal(field('Due date (optional)').onSubmitEditing, undefined);
});
