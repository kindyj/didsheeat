import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Household } from '@didsheeat/shared';
import { createElement } from 'react';

import {
  BABY,
  HOUSEHOLD,
  memoryStorage,
  offline,
  openScreen,
  smallServer,
} from '../testing/index.ts';
import { SettingsScreen } from './index.ts';

const TWIN = { ...BABY, id: '55555555-5555-4555-8555-555555555555', name: 'Mockling' };
const THIRD = { ...BABY, id: '66666666-6666-4666-8666-666666666666', name: 'Fakeling' };
const BOB = {
  id: '3f1b7a52-0c5e-4d0c-9c0b-2a7d5a3e9f10',
  email: 'bob@example.test',
  joined_at_ms: 2,
};
const SHARED: Household = { ...HOUSEHOLD, caregivers: [...HOUSEHOLD.caregivers, BOB] };

async function openMenu(
  kept: Parameters<typeof smallServer>[0] = {},
  texts: [string, string][] = [],
) {
  const server = smallServer(kept);
  const storage = memoryStorage(new Map(texts));
  const opened = await openScreen(createElement(SettingsScreen), {
    token: 'token-1',
    server,
    storage,
  });
  await opened.catchUp();
  return { server, ...opened };
}

test('settings are a menu of four, with the way home and the legal texts', async () => {
  const { links, button } = await openMenu();
  assert.deepEqual(
    links().map(({ href }) => href),
    ['/', '/this-device', '/babies', '/household', '/account', '/privacy', '/terms'],
  );
  for (const gone of ['Sign out', 'Delete my account', 'Send the invitation', 'Add a baby']) {
    assert.throws(() => button(gone), gone);
  }
});

test('the menu says what is set on this device', async () => {
  const words = async (...texts: [string, string][]) => (await openMenu({}, texts)).text();
  assert.ok((await words()).includes('Dark, ml and kg'));
  assert.ok((await words(['display_units', 'us'])).includes('Dark, oz and lb'));
  assert.ok(
    (await words(['weigh_in_units', 'us'], ['theme', 'light'])).includes('Light, ml and lb'),
  );
});

test('the menu names one baby or two, and counts more so that it does not grow', async () => {
  const words = async (...babies: (typeof BABY)[]) => (await openMenu({ babies })).text();
  assert.ok((await words()).includes('No baby yet'));
  assert.match(await words(BABY), /Babies Testling Everybody/);
  assert.ok((await words(BABY, TWIN)).includes('Testling and Mockling'));
  const three = await words(BABY, TWIN, THIRD);
  assert.ok(three.includes('3 babies') && !three.includes('Testling'));
  const long = await words({ ...BABY, name: 'Testling '.repeat(10).trim() }, TWIN);
  assert.ok(long.includes('2 babies') && !long.includes('Testling'));
});

test('the menu says who is in the household, and which account is signed in', async () => {
  const words = async (household: Household) => (await openMenu({ household })).text();
  const alone = await words(HOUSEHOLD);
  assert.ok(alone.includes('Only you'));
  assert.ok(alone.includes('ada@example.test'));
  assert.ok(alone.includes('Sign out, or delete your account') && !alone.includes('only you:'));
  const shared = await words(SHARED);
  assert.ok(shared.includes('2 people, and you are the owner'));
  assert.ok(shared.includes('Sign out, and how to leave or delete'));
  const bobs = await words({ ...SHARED, owner_caregiver_id: BOB.id });
  assert.ok(bobs.includes('2 people, and you are not the owner'));
  assert.ok(bobs.includes('Affects only you: sign out, leave, delete'));
  assert.ok(!bobs.includes(BOB.email));
});

test('the menu leads everywhere while it is read and when it cannot be', async () => {
  const server = smallServer();
  const release = server.hold();
  const { text, links, press, catchUp } = await openScreen(createElement(SettingsScreen), {
    token: 'token-1',
    server,
  });
  assert.equal(text().split('Loading…').length - 1, 3);
  assert.equal(links().length, 7);

  server.failure = offline;
  release();
  await catchUp();
  assert.equal(text().split('cannot be reached').length - 1, 1, 'the problem is said once');
  assert.ok(!text().includes('Loading…'));
  assert.ok(text().includes('Dark, ml and kg'));
  assert.equal(links().length, 7);

  server.failure = undefined;
  await press('Try again');
  await catchUp();
  assert.ok(text().includes('Testling') && text().includes('Only you'));
  assert.ok(!text().includes('cannot be reached'));
});

test('the menu says so when only the household cannot be read', async () => {
  const server = smallServer();
  const send: typeof fetch = async (url, init) => {
    if (String(url).endsWith('/household')) throw offline();
    return server.send(url, init);
  };
  const { text, catchUp } = await openScreen(createElement(SettingsScreen), {
    token: 'token-1',
    server: { requests: server.requests, send },
  });
  await catchUp();
  assert.ok(text().includes('cannot be reached') && text().includes('Testling'));
  assert.ok(!text().includes('Loading…'));
  // Nothing is promised about leaving or deleting before the household is known.
  assert.ok(text().includes('Sign out, and more about your account'));
});

test('the four lines stand closer on a low screen', async () => {
  const heightAt = async (phone_height: number) => {
    const opening = { token: 'token-1', server: smallServer(), phone_height };
    const { button } = await openScreen(createElement(SettingsScreen), opening);
    return (button('Babies').style as { minHeight: number }).minHeight;
  };
  assert.ok((await heightAt(667)) < (await heightAt(844)));
});
