import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Household } from '@didsheeat/shared';
import { createElement, Fragment } from 'react';

import { LogBottleScreen } from '../feedings/index.ts';
import { HomeScreen } from '../home/index.ts';
import { BabiesScreen, SettingsScreen } from '../settings/index.ts';
import {
  BABY,
  bottleFeeding,
  breastTimer,
  HOUSEHOLD,
  memoryStorage,
  offline,
  OPENED_AT_MS,
  openScreen,
  refusal,
  smallBrowser,
  smallServer,
} from '../testing/index.ts';
import { PALETTES } from '../theme/index.ts';
import { BabyScreen } from './index.ts';

const TWIN = { ...BABY, id: '55555555-5555-4555-8555-555555555555', name: 'Mockling' };
const THIRD = { ...BABY, id: '66666666-6666-4666-8666-666666666666', name: 'Fakeling' };
const BOB = {
  id: '3f1b7a52-0c5e-4d0c-9c0b-2a7d5a3e9f10',
  email: 'bob@example.test',
  joined_at_ms: 2,
};
/** Bob owns it, and Ada is signed in. */
const BOBS: Household = {
  ...HOUSEHOLD,
  caregivers: [...HOUSEHOLD.caregivers, BOB],
  owner_caregiver_id: BOB.id,
};
const CONFIRMATION = `Type ${BABY.name} to confirm`;

const baby_screen = createElement(BabyScreen);
/** Home stays on the page, as it does under a baby's own screen. */
const home_and_baby = createElement(Fragment, null, createElement(HomeScreen), baby_screen);

interface Opening {
  household?: Household;
  babies?: (typeof BABY)[];
  chosen_baby_id?: string;
}

async function open(
  screen = baby_screen,
  { household = HOUSEHOLD, babies = [BABY, TWIN], chosen_baby_id = BABY.id }: Opening = {},
) {
  const server = smallServer({
    household,
    babies,
    feedings: [bottleFeeding({})],
    breast_timers: [breastTimer({})],
  });
  const texts = new Map([['chosen_baby_id', chosen_baby_id]]);
  const opened = await openScreen(screen, {
    token: 'token-1',
    server,
    storage: memoryStorage(texts),
    browser: smallBrowser(`/baby?id=${BABY.id}`),
  });
  await opened.catchUp();
  return { server, texts, ...opened };
}

test('the owner is offered to delete a baby, in the colour of danger', async () => {
  const { textsReading } = await open();
  assert.equal(textsReading('Delete this baby')[0]?.style.color, PALETTES.dark.danger);
});

test('what stands above the question stays while it is asked, so its answer comes lower', async () => {
  const { text, press } = await open();
  await press('Delete this baby');
  assert.match(text(), /It is erased for everybody\..*cannot be undone.*Delete for good/);
});

test('a caregiver who is not the owner is not offered to delete a baby', async () => {
  const { text } = await open(baby_screen, { household: BOBS });
  assert.ok(text().includes('Save changes'));
  assert.ok(!text().includes('Delete this baby'));
});

test('a baby’s own screen and the one for adding lead back to the babies', async () => {
  const { links } = await open();
  assert.deepEqual(links(), [{ label: 'Babies', href: '/babies' }]);
  const adding = await openScreen(baby_screen, { token: 'token-1', server: smallServer() });
  assert.deepEqual(adding.links(), [{ label: 'Babies', href: '/babies' }]);
});

test('a baby that is only being added cannot be deleted', async () => {
  const { text, catchUp } = await openScreen(baby_screen, {
    token: 'token-1',
    server: smallServer(),
  });
  await catchUp();
  assert.ok(text().includes('Add a baby'));
  assert.ok(!text().includes('Delete this baby'));
});

test('the owner is told what is erased, and types the name before the button works', async () => {
  const { text, press, type, isDisabled, server } = await open();
  await press('Delete this baby');
  assert.ok(text().includes('every feeding, diaper and weigh-in recorded'));
  assert.ok(text().includes('the date of birth, the due date, the sex and every'));
  assert.ok(text().includes('cannot be undone'));

  assert.equal(isDisabled('Delete for good'), true);
  for (const typed of ['Testlin', 'testling', TWIN.name]) {
    await type(CONFIRMATION, typed);
    assert.equal(isDisabled('Delete for good'), true, typed);
  }
  await type(CONFIRMATION, BABY.name);
  assert.equal(isDisabled('Delete for good'), false);
  assert.deepEqual(server.writes(), []);

  await press('Keep this baby');
  assert.ok(!text().includes('cannot be undone'));
  await press('Delete this baby');
  assert.equal(isDisabled('Delete for good'), true);
});

test('after deleting a baby, every screen drops it and shows the other', async () => {
  const { text, press, type, catchUp, visited, server, texts } = await open(home_and_baby);
  assert.ok(text().includes('118 ml'));
  await press('Delete this baby');
  await type(CONFIRMATION, BABY.name);
  await press('Delete for good');
  await catchUp();

  const [{ method, url } = {}] = server.writes();
  const address = `https://example.test/api/babies/${BABY.id}?updated_at_ms=${OPENED_AT_MS + 1}`;
  assert.deepEqual([method, url], ['DELETE', address]);
  assert.deepEqual(visited, ['dismissTo /babies']);
  assert.ok(!text().includes(BABY.name) && !text().includes('118 ml'));
  assert.ok(!text().includes('since'), 'the timer is gone');
  assert.ok(text().includes('No feeding in the last 7 days'));
  assert.equal(texts.get('chosen_baby_id'), undefined);
});

test('after deleting a baby, what was read of it is gone before anything new is answered', async () => {
  const { text, press, type, setFocused, catchUp, server } = await open(home_and_baby);
  await press('Delete this baby');
  await type(CONFIRMATION, BABY.name);
  // Home is then behind the screen, and reads nothing.
  await setFocused(false);
  await press('Delete for good');
  await catchUp();
  assert.equal(server.requests.at(-1)?.method, 'DELETE');
  assert.ok(!text().includes(BABY.name) && !text().includes('118 ml'));
});

test('deleting a baby leaves the device on the one it had switched to', async () => {
  const babies = [BABY, TWIN, THIRD];
  const { press, type, catchUp, texts } = await open(home_and_baby, {
    babies,
    chosen_baby_id: THIRD.id,
  });
  await press('Delete this baby');
  await type(CONFIRMATION, BABY.name);
  await press('Delete for good');
  await catchUp();
  assert.equal(texts.get('chosen_baby_id'), THIRD.id);
});

test('a deletion that fails says why, and can be sent again', async () => {
  const { text, press, type, visited, server } = await open();
  await press('Delete this baby');
  await type(CONFIRMATION, BABY.name);
  server.failure = offline;
  await press('Delete for good');
  assert.ok(text().includes('cannot be reached'));
  server.failure = () => refusal(403, 'Only the owner of the household can delete a baby.');
  await press('Delete for good');
  assert.ok(text().includes('Only the owner of the household can delete a baby.'));
  assert.deepEqual(visited, []);
  server.failure = undefined;
  await press('Delete for good');
  assert.deepEqual(visited, ['dismissTo /babies']);
});

test('a baby that another caregiver changed meanwhile is not taken for deleted', async () => {
  const { text, press, type, catchUp, visited, server } = await open();
  await press('Delete this baby');
  await type(CONFIRMATION, BABY.name);
  server.failure = () => Response.json({ ...BABY, updated_at_ms: OPENED_AT_MS + 9 });
  await press('Delete for good');
  await catchUp();
  assert.ok(text().includes('Another caregiver has changed this baby since.'));
  assert.deepEqual(visited, []);
});

test('saving a baby that was deleted meanwhile says so', async () => {
  const { text, press, catchUp, visited, server } = await open();
  server.failure = () =>
    Response.json({ id: BABY.id, is_deleted: true, updated_at_ms: OPENED_AT_MS });
  await press('Save changes');
  await catchUp();
  assert.ok(text().includes('Another caregiver deleted this baby.'));
  assert.deepEqual(visited, []);
});

test('another caregiver’s device drops a deleted baby on its next read', async () => {
  const screens = createElement(
    Fragment,
    null,
    createElement(HomeScreen),
    createElement(SettingsScreen),
    createElement(BabiesScreen),
  );
  const { text, passTime, catchUp, server, texts } = await open(screens, { household: BOBS });
  assert.ok(text().includes(BABY.name) && text().includes('118 ml'));
  server.deleteBaby(BABY.id);
  await passTime(30_000);
  await catchUp();
  assert.ok(!text().includes(BABY.name) && !text().includes('118 ml'));
  assert.ok(text().includes(TWIN.name));
  assert.equal(texts.get('chosen_baby_id'), undefined);
});

test('another caregiver’s device stays on the baby it had switched to', async () => {
  const { text, passTime, catchUp, server, texts } = await open(createElement(HomeScreen), {
    household: BOBS,
    babies: [BABY, TWIN, THIRD],
    chosen_baby_id: THIRD.id,
  });
  server.deleteBaby(BABY.id);
  await passTime(30_000);
  await catchUp();
  assert.ok(!text().includes(BABY.name));
  assert.equal(texts.get('chosen_baby_id'), THIRD.id);
});

test('when the only baby is deleted, another caregiver’s device asks for one', async () => {
  const { text, passTime, catchUp, server } = await open(createElement(LogBottleScreen), {
    household: BOBS,
    babies: [BABY],
  });
  server.deleteBaby(BABY.id);
  await passTime(30_000);
  await catchUp();
  assert.ok(text().includes('Add your baby to start.'));
});

test('a screen that is not looked at drops a baby another screen has seen gone', async () => {
  const { text, setFocused, catchUp, services, server } = await open(createElement(HomeScreen), {
    household: BOBS,
  });
  assert.ok(text().includes(BABY.name) && text().includes('118 ml'));
  await setFocused(false);
  server.deleteBaby(BABY.id);
  services.shown_household.seeBabies([TWIN.id]);
  await catchUp();
  assert.ok(!text().includes(BABY.name) && !text().includes('118 ml'));
});

test('deleting a baby is not offered while the household cannot be read', async () => {
  const server = smallServer({ household: BOBS });
  const send: typeof fetch = async (url, init) => {
    if (String(url).endsWith('/household')) throw offline();
    return server.send(url, init);
  };
  const { text, catchUp } = await openScreen(baby_screen, {
    token: 'token-1',
    server: { requests: server.requests, send },
    browser: smallBrowser(`/baby?id=${BABY.id}`),
  });
  await catchUp();
  assert.ok(text().includes('Save changes'));
  assert.ok(!text().includes('Delete this baby'));
});
