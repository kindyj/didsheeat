import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createElement } from 'react';

import {
  HOUSEHOLD,
  memoryStorage,
  offline,
  openScreen,
  refusal,
  smallServer,
} from '../testing/index.ts';
import { SettingsScreen } from './index.ts';

async function openSettings(texts = new Map<string, string>(), household = HOUSEHOLD) {
  const server = smallServer({ household });
  const storage = memoryStorage(texts);
  const screen = createElement(SettingsScreen);
  return { server, texts, ...(await openScreen(screen, { token: 'token-1', server, storage })) };
}

test('light mode is a choice, kept on the device', async () => {
  const { press, services, texts } = await openSettings();
  assert.equal(services.theme_name.get(), 'dark');
  await press('Light');
  assert.equal(services.theme_name.get(), 'light');
  assert.equal(texts.get('theme'), 'light');
});

test('metric units are a choice, kept on the device', async () => {
  const { press, texts } = await openSettings();
  await press('Millilitres and kilograms');
  assert.equal(texts.get('display_units'), 'metric');
});

test('settings list the household, and invite another caregiver to it', async () => {
  const { text, type, press, server } = await openSettings();
  assert.ok(text().includes('ada@example.test (you)'));
  await type('Email address', 'bob@example.test');
  server.failure = () => refusal(409, 'They are already here.');
  await press('Send the invitation');
  assert.ok(text().includes('They are already here.'));
  server.failure = undefined;
  await press('Send the invitation');
  assert.deepEqual(server.writes()[1]?.body, { email: 'bob@example.test' });
  assert.ok(text().includes('Sent to bob@example.test'));
});

test('a caregiver who is not the owner is told who is, and is not offered to invite', async () => {
  const bob = {
    id: '3f1b7a52-0c5e-4d0c-9c0b-2a7d5a3e9f10',
    email: 'bob@example.test',
    joined_at_ms: 2,
  };
  const { text } = await openSettings(new Map(), {
    ...HOUSEHOLD,
    caregivers: [...HOUSEHOLD.caregivers, bob],
    owner_caregiver_id: bob.id,
  });
  assert.ok(text().includes('Only the owner of the household, bob@example.test, can invite'));
  assert.ok(!text().includes('Send the invitation'));
});

test('settings lead to the privacy policy, the terms and signing out', async () => {
  const { text, press, session } = await openSettings();
  assert.ok(text().includes('Privacy policy') && text().includes('Terms of use'));
  await press('Sign out');
  assert.equal(session.getStatus(), 'signed_out');
});

test('an account is deleted only after a second press, and then the device is signed out', async () => {
  const { text, press, server, session } = await openSettings();
  await press('Delete my account');
  assert.deepEqual(server.writes(), []);
  assert.ok(text().includes('cannot be undone'));
  assert.ok(text().includes('make one of them the owner first'));

  server.failure = offline;
  await press('Delete it for good');
  assert.ok(text().includes('cannot be reached'));
  assert.equal(session.getStatus(), 'signed_in');

  server.failure = undefined;
  await press('Delete it for good');
  const { method, url } = server.writes()[1] ?? {};
  assert.deepEqual([method, url], ['DELETE', 'https://example.test/api/account']);
  assert.equal(session.getStatus(), 'signed_out');
});

test('amounts and weights are metric until a caregiver chooses, and ounces are kept', async () => {
  const { press, button, services, texts } = await openSettings();
  assert.equal(services.display_units.get(), 'metric');
  assert.equal(button('Millilitres and kilograms')['aria-checked'], true);
  await press('Ounces and pounds');
  assert.equal(texts.get('display_units'), 'us');
});
