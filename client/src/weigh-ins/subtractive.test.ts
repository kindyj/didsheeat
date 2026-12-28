import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createElement } from 'react';

import {
  memoryStorage,
  openScreen,
  ouncesStorage,
  smallServer,
  weighIn,
} from '../testing/index.ts';
import { LogWeighInScreen } from './index.ts';

const TOGETHER_KG = 'Person holding the baby, in kg';
const ALONE_KG = 'The same person alone, in kg';
const TOGETHER_LB = 'Person holding the baby, in lb';
const ALONE_LB = 'The same person alone, in lb';

async function open({ storage = memoryStorage(), server = smallServer() } = {}) {
  const opening = { token: 'token-1', server, storage };
  return { server, ...(await openScreen(createElement(LogWeighInScreen), opening)) };
}

test('the difference of two readings is shown, and is what is saved', async () => {
  const { text, type, press, server } = await open();
  await press('Subtractive');
  await type(TOGETHER_KG, '75.3');
  assert.ok(!text().includes('The baby weighs'));
  await type(ALONE_KG, '71.2');
  assert.ok(text().includes('The baby weighs 4.1 kg.'));
  await press('Clothed');
  await press('Save weigh-in');
  const [saved] = server.writes();
  assert.deepEqual(Object.keys(saved?.body as object).sort(), [
    'baby_id',
    'is_clothed',
    'note',
    'occurred_at_ms',
    'updated_at_ms',
    'utc_offset_mins',
    'weight_grams',
  ]);
  assert.equal(server.kept.weigh_ins[0]?.weight_grams, 4100);
});

test('a caregiver who chose ounces types the readings in pounds with a decimal', async () => {
  const { text, type, press, server } = await open({ storage: ouncesStorage() });
  await press('Subtractive');
  await type(TOGETHER_LB, '163.4');
  await type(ALONE_LB, '155.2');
  assert.ok(text().includes('The baby weighs 8 lb 3.2 oz.'));
  await press('Unclothed');
  await press('Save weigh-in');
  assert.equal(server.kept.weigh_ins[0]?.weight_grams, 3719);
});

test('a difference that is not a weight a baby can have is not sent', async () => {
  const { text, type, press, server } = await open();
  await press('Subtractive');
  await press('Clothed');
  for (const [together, alone] of [
    ['75.3', ''],
    ['71.2', '75.3'],
    ['75.3', '75.2'],
    ['130', '71.2'],
  ] as const) {
    await type(TOGETHER_KG, together);
    await type(ALONE_KG, alone);
    assert.ok(!text().includes('The baby weighs'));
    await press('Save weigh-in');
    assert.ok(text().includes('Enter both weights in kg.'), `${together}, ${alone}`);
  }
  assert.deepEqual(server.writes(), []);
});

test('going from one way to the other keeps what was typed, and saves the one in sight', async () => {
  const { type, press, field, server } = await open();
  await type('Weight in kg', '4.2');
  await press('Subtractive');
  await type(TOGETHER_KG, '75.3');
  await type(ALONE_KG, '71.2');
  await press('Direct');
  assert.equal(field('Weight in kg').value, '4.2');
  await press('Subtractive');
  assert.equal(field(TOGETHER_KG).value, '75.3');
  await press('Direct');
  await press('Unclothed');
  await press('Save weigh-in');
  assert.equal(server.kept.weigh_ins[0]?.weight_grams, 4200);
});

test('a weigh-in to change shows its weight, and can be weighed again the other way', async () => {
  const server = smallServer({ weigh_ins: [weighIn({ weight_grams: 4100, is_clothed: true })] });
  const { press, type, field, button } = await open({ server });
  await press('4.1 kg, clothed');
  assert.equal(field('Weight in kg').value, '4.1');
  assert.equal(button('Clothed')['aria-checked'], true);
  await press('Subtractive');
  await type(TOGETHER_KG, '75.5');
  await type(ALONE_KG, '71.2');
  await press('Save changes');
  assert.equal(server.kept.weigh_ins[0]?.weight_grams, 4300);
  assert.equal(server.kept.weigh_ins[0]?.is_clothed, true);
});
