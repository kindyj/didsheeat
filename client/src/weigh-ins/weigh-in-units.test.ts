import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createElement, type FunctionComponent } from 'react';

import { DeviceScreen } from '../settings/index.ts';
import {
  bottleFeeding,
  memoryStorage,
  openScreen,
  smallServer,
  weighIn,
} from '../testing/index.ts';
import { DayScreen } from '../timeline/index.ts';
import { LogWeighInScreen } from './index.ts';

const TOGETHER_KG = 'Person holding the baby, in kg';
const ALONE_KG = 'The same person alone, in kg';
const TOGETHER_LB = 'Person holding the baby, in lb';
const ALONE_LB = 'The same person alone, in lb';

/** A device, which keeps its choices from one opening to the next. */
function device(kept: [string, string][] = []) {
  const texts = new Map(kept);
  const server = smallServer({
    weigh_ins: [weighIn({ weight_grams: 3416 })],
    feedings: [bottleFeeding({ volume_ml: 118 })],
  });
  const open = (screen: FunctionComponent) =>
    openScreen(createElement(screen), {
      token: 'token-1',
      server,
      storage: memoryStorage(texts),
    });
  return { texts, server, open };
}

test('weigh-ins are in the units of the settings until the toggle is used', async () => {
  for (const [kept, chosen, weight] of [
    [[], 'Kilograms', '3.416 kg'],
    [[['display_units', 'us']], 'Pounds and ounces', '7 lb 8.5 oz'],
  ] as [[string, string][], string, string][]) {
    const { texts, open } = device(kept);
    const { button, text } = await open(LogWeighInScreen);
    assert.equal(button(chosen)['aria-checked'], true);
    assert.ok(text().includes(weight), text());
    assert.equal(texts.get('weigh_in_units'), undefined);
  }
});

test('the toggle changes the form and the list, and not the settings', async () => {
  const { texts, open, server } = device();
  const { press, type, text, field, services } = await open(LogWeighInScreen);
  await press('Pounds and ounces');
  assert.ok(text().includes('7 lb 8.5 oz') && !text().includes('3.416 kg'));
  assert.equal(services.display_units.get(), 'metric');
  assert.equal(texts.get('display_units'), undefined);
  assert.equal(texts.get('weigh_in_units'), 'us');

  await type('Pounds', '8');
  assert.throws(() => field('Weight in kg'));
  await press('Unclothed');
  await press('Save weigh-in');
  assert.equal(server.kept.weigh_ins.at(-1)?.weight_grams, 3629);
});

test('the choice is there when the page is opened again, whatever the settings become', async () => {
  const { open } = device();
  await (await open(LogWeighInScreen)).press('Pounds and ounces');

  const settings = await open(DeviceScreen);
  assert.equal(settings.button('Millilitres')['aria-checked'], true);
  assert.equal(settings.button('Pounds and ounces')['aria-checked'], true);
  await settings.press('Ounces');
  await settings.press('Millilitres');

  const { button, text, press, field } = await open(LogWeighInScreen);
  assert.equal(button('Pounds and ounces')['aria-checked'], true);
  assert.ok(text().includes('7 lb 8.5 oz'));
  await press('Subtractive');
  assert.equal(field(TOGETHER_LB).value, '');
});

test('the choice made in the settings is the one on the page', async () => {
  const { open, texts } = device();
  await (await open(DeviceScreen)).press('Pounds and ounces');
  assert.equal(texts.get('weigh_in_units'), 'us');
  assert.equal(texts.get('display_units'), undefined);

  const { button, text } = await open(LogWeighInScreen);
  assert.equal(button('Pounds and ounces')['aria-checked'], true);
  assert.ok(text().includes('7 lb 8.5 oz'));
});

test('the day and its form use the weigh-in units, and the rest of the day does not', async () => {
  const { open } = device([['display_units', 'us']]);
  await (await open(LogWeighInScreen)).press('Kilograms');

  const { text, press, field, button, services } = await open(DayScreen);
  assert.ok(text().includes('Weighed 3.416 kg'), text());
  assert.ok(text().includes('4 oz of formula'), text());
  assert.equal(services.display_units.get(), 'us');
  await press('Weighed 3.416 kg');
  assert.equal(field('Weight in kg').value, '3.416');
  assert.throws(() => button('Kilograms'), 'a weigh-in being changed has no toggle');
});

test('changing the units empties the weights typed, and keeps the rest of the form', async () => {
  const { open, server, texts } = device();
  const { press, type, field, button } = await open(LogWeighInScreen);
  await type('Weight in kg', '4.2');
  await press('Subtractive');
  await type(TOGETHER_KG, '75.3');
  await type(ALONE_KG, '71.2');
  await press('Clothed');
  await type('Note (optional)', 'Clinic');

  await press('Kilograms');
  assert.equal(field(TOGETHER_KG).value, '75.3', 'the units already chosen change nothing');
  assert.equal(texts.get('weigh_in_units'), 'metric', 'and are kept from then on');

  await press('Pounds and ounces');
  assert.equal(field(TOGETHER_LB).value, '');
  assert.equal(field(ALONE_LB).value, '');
  assert.equal(field('Note (optional)').value, 'Clinic');
  assert.equal(button('Clothed')['aria-checked'], true);
  await press('Save weigh-in');
  assert.deepEqual(server.writes(), []);

  await press('Kilograms');
  await press('Direct');
  assert.equal(field('Weight in kg').value, '');
});
