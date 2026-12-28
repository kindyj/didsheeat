import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createElement } from 'react';

import { memoryStorage, openScreen, smallServer } from '../testing/index.ts';
import { DeviceScreen } from './index.ts';

async function openDevice(texts = new Map<string, string>()) {
  const server = smallServer();
  const storage = memoryStorage(texts);
  const screen = createElement(DeviceScreen);
  return { server, texts, ...(await openScreen(screen, { token: 'token-1', server, storage })) };
}

test('light mode is a choice, kept on the device', async () => {
  const { press, services, texts } = await openDevice();
  assert.equal(services.theme_name.get(), 'dark');
  await press('Light');
  assert.equal(services.theme_name.get(), 'light');
  assert.equal(texts.get('theme'), 'light');
});

test('metric units are a choice, kept on the device', async () => {
  const { press, texts } = await openDevice();
  await press('Millilitres');
  assert.equal(texts.get('display_units'), 'metric');
});

test('amounts are metric until a caregiver chooses, and ounces are kept', async () => {
  const { press, button, services, texts } = await openDevice();
  assert.equal(services.display_units.get(), 'metric');
  assert.equal(button('Millilitres')['aria-checked'], true);
  await press('Ounces');
  assert.equal(texts.get('display_units'), 'us');
});

test('the two choices of units are named by what is measured', async () => {
  const { text } = await openDevice();
  assert.ok(text().includes('Units for bottles and pumping'));
  assert.ok(text().includes('Units for weigh-ins'));
  assert.ok(!text().includes('Amounts and weights'));
});

test('weigh-ins follow bottles and pumping until chosen, and the screen says so', async () => {
  const { press, button, text, texts } = await openDevice();
  assert.equal(button('Kilograms')['aria-checked'], true);
  assert.ok(text().includes('follow the choice above until you choose'));
  await press('Ounces');
  assert.equal(button('Pounds and ounces')['aria-checked'], true);
  assert.equal(texts.get('weigh_in_units'), undefined);

  await press('Kilograms');
  assert.equal(texts.get('weigh_in_units'), 'metric');
  assert.equal(texts.get('display_units'), 'us');
  assert.ok(!text().includes('until you choose'));
  assert.ok(text().includes('Changing it in one place changes it in both.'));
  await press('Millilitres');
  await press('Ounces');
  assert.equal(button('Kilograms')['aria-checked'], true);
});

test('this device asks the server for nothing, and leads back to settings', async () => {
  const { server, links } = await openDevice();
  assert.deepEqual(server.requests, []);
  assert.deepEqual(links(), [{ label: 'Settings', href: '/settings' }]);
});
