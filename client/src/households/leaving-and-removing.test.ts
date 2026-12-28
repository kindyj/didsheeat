import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Household } from '@didsheeat/shared';
import { createElement, Fragment } from 'react';

import { HomeScreen } from '../home/index.ts';
import { AccountScreen, BabiesScreen } from '../settings/index.ts';
import {
  BABY,
  bottleFeeding,
  HOUSEHOLD,
  memoryStorage,
  moveToFreshHousehold,
  offline,
  openScreen,
  refusal,
  smallBrowser,
  smallServer,
} from '../testing/index.ts';
import { CaregiverScreen, HouseholdScreen } from './index.ts';

const BOB = {
  id: '3f1b7a52-0c5e-4d0c-9c0b-2a7d5a3e9f10',
  email: 'bob@example.test',
  joined_at_ms: 2,
};
const CAT = {
  id: '6c2a9d41-7b0e-4f5a-8d3c-1e9f0a2b4c57',
  email: 'cat@example.test',
  joined_at_ms: 3,
};
/** The signed-in caregiver, Ada, owns it. */
const SHARED: Household = { ...HOUSEHOLD, caregivers: [...HOUSEHOLD.caregivers, BOB] };
/** Bob owns it, and Ada is signed in. */
const BOBS: Household = { ...SHARED, owner_caregiver_id: BOB.id };
const HANDED_OVER_FIRST =
  'You are the owner of a household with other people in it. Make another caregiver its owner first.';

const HOUSEHOLD_URL = 'https://example.test/api/household';
const account = createElement(AccountScreen);
const household_screen = createElement(HouseholdScreen);
const bobs_screen = createElement(CaregiverScreen);
/** What settings lead to that shows something of the household. */
const settings = createElement(
  Fragment,
  null,
  createElement(BabiesScreen),
  household_screen,
  account,
);
/** Home stays on the page, as it does under settings. */
const both = createElement(Fragment, null, createElement(HomeScreen), settings);

async function open(household: Household, screen = settings) {
  const server = smallServer({ household, feedings: [bottleFeeding({})] });
  const texts = new Map([['chosen_baby_id', BABY.id]]);
  const storage = memoryStorage(texts);
  return {
    server,
    texts,
    storage,
    // The address is that of Bob's own screen, and the others take nothing from it.
    ...(await openScreen(screen, {
      token: 'token-1',
      server,
      storage,
      browser: smallBrowser(`/caregiver?id=${BOB.id}`),
    })),
  };
}

const assertAllOfTheOld = (words: string) => {
  for (const old of [BABY.name, BOB.email, '118 ml']) assert.ok(words.includes(old), old);
};
const assertNothingOfTheOld = (words: string, texts: Map<string, string>) => {
  for (const old of [BABY.name, BOB.email, '118 ml']) assert.ok(!words.includes(old), old);
  for (const kept of texts.values()) assert.ok(!kept.includes(BABY.id), 'the old baby is kept');
};

test('the owner is led to each other caregiver, and not to their own name', async () => {
  const { links } = await open({ ...HOUSEHOLD, caregivers: [...SHARED.caregivers, CAT] });
  const led_to = links().filter(({ href }) => href?.startsWith('/caregiver'));
  assert.deepEqual(led_to, [
    { label: `${BOB.email} ›`, href: `/caregiver?id=${BOB.id}` },
    { label: `${CAT.email} ›`, href: `/caregiver?id=${CAT.id}` },
  ]);
});

test('an owner who is alone is offered neither Remove nor leaving', async () => {
  const { text, links } = await open(HOUSEHOLD);
  assert.ok(text().includes('ada@example.test (you)'));
  assert.ok(!text().includes('Remove') && !text().includes('Make them the owner'));
  assert.ok(!links().some(({ href }) => href?.startsWith('/caregiver')));
  assert.ok(!text().includes('Leave this household'));
});

test('a caregiver who is not the owner may leave, and is not offered to remove anyone', async () => {
  const { text, links, button } = await open(BOBS);
  assert.ok(button('Leave this household'));
  assert.ok(!text().includes('Remove') && !text().includes('Make them the owner'));
  assert.ok(!links().some(({ href }) => href?.startsWith('/caregiver')));
});

test('a caregiver is removed only after a confirmation that says what happens', async () => {
  const { text, press, server, visited } = await open(SHARED, bobs_screen);
  await press('Remove from the household');
  assert.ok(text().includes(`Remove ${BOB.email} from this household?`));
  assert.ok(text().includes('a fresh, empty household'));
  assert.ok(text().includes('stays here'));
  await press('Keep them');
  assert.ok(!text().includes('a fresh, empty household'));
  assert.deepEqual(server.writes(), []);

  await press('Remove from the household');
  await press('Remove them');
  const [{ method, url } = {}] = server.writes();
  assert.deepEqual([method, url], ['DELETE', `${HOUSEHOLD_URL}/caregivers/${BOB.id}`]);
  assert.deepEqual(visited, ['dismissTo /household']);
  const { text: textAfter } = await openScreen(household_screen, { token: 'token-1', server });
  assert.ok(textAfter().includes('ada@example.test (you)') && !textAfter().includes(BOB.email));
});

test('after a removal or a hand-over, the old list is not shown while it is read again', async () => {
  for (const [first, second] of [
    ['Remove from the household', 'Remove them'],
    ['Make them the owner', 'Make them the owner'],
  ] as const) {
    const server = smallServer({ household: SHARED });
    let release = () => {};
    const send: typeof fetch = async (url, init) => {
      const reply = await server.send(url, init);
      if (init?.method !== 'GET') release = server.hold();
      return reply;
    };
    const { text, press, catchUp } = await openScreen(
      createElement(Fragment, null, household_screen, bobs_screen),
      {
        token: 'token-1',
        server: { requests: server.requests, send },
        browser: smallBrowser(`/caregiver?id=${BOB.id}`),
      },
    );
    await press(first);
    await press(second);
    assert.ok(text().includes('Loading…') && !text().includes(BOB.email), text());
    release();
    await catchUp();
    assert.ok(!text().includes('Loading…') && text().includes('ada@example.test (you)'));
  }
});

test('a refused removal leaves the person as they were', async () => {
  const { text, press, server, button, visited } = await open(SHARED, bobs_screen);
  await press('Remove from the household');
  server.failure = () => refusal(403, 'Only the owner of the household can remove others.');
  await press('Remove them');
  assert.ok(text().includes('Only the owner of the household can remove others.'));
  assert.deepEqual(visited, []);
  await press('Keep them');
  assert.ok(text().includes(BOB.email));
  assert.ok(button('Remove from the household') && button('Make them the owner'));
});

test('only one question is asked at a time, where its button was', async () => {
  const { text, press } = await open(SHARED, bobs_screen);
  await press('Make them the owner');
  assert.ok(!text().includes('Remove from the household'));
  await press('Stay the owner');
  await press('Remove from the household');
  assert.ok(text().includes('There is one owner.'), 'what is above keeps its place');
});

test('an owner is told to hand over before leaving, and can', async () => {
  const shared = await open(SHARED);
  assert.ok(shared.text().includes(HANDED_OVER_FIRST));
  assert.throws(() => shared.button('Leave this household'));

  const { text, press, server, storage, visited } = await open(SHARED, bobs_screen);
  await press('Make them the owner');
  assert.ok(text().includes(`Make ${BOB.email} the owner?`));
  assert.ok(text().includes('invites and removes people'));
  assert.deepEqual(server.writes(), []);
  await press('Make them the owner');
  const [{ method, url, body } = {}] = server.writes();
  assert.deepEqual([method, url], ['PUT', `${HOUSEHOLD_URL}/owner`]);
  assert.deepEqual(body, { caregiver_id: BOB.id });
  assert.deepEqual(visited, ['dismissTo /household']);

  const after = await openScreen(settings, { token: 'token-1', server, storage });
  await after.catchUp();
  assert.ok(after.text().includes(`Only the owner of the household, ${BOB.email}`));
  assert.ok(after.button('Leave this household'));
  assert.ok(!after.links().some(({ href }) => href?.startsWith('/caregiver')));
});

test('a refused hand-over is said, and the owner stays the owner', async () => {
  const { text, press, server, button, visited } = await open(SHARED, bobs_screen);
  await press('Make them the owner');
  server.failure = offline;
  await press('Make them the owner');
  assert.ok(text().includes('cannot be reached'));
  assert.deepEqual(visited, []);
  await press('Stay the owner');
  assert.ok(button('Make them the owner'));
});

test('leaving is confirmed first, and then nothing of the old household is left', async () => {
  const { text, press, server, texts } = await open(BOBS, both);
  assert.ok(text().includes(BABY.name) && text().includes('118 ml'));
  await press('Leave this household');
  assert.ok(text().includes('a fresh, empty household of your own'));
  assert.ok(text().includes('stay with the household you leave'));
  assert.deepEqual(server.writes(), []);

  await press('Yes, leave');
  const [{ method, url } = {}] = server.writes();
  assert.deepEqual([method, url], ['POST', `${HOUSEHOLD_URL}/leave`]);
  assertNothingOfTheOld(text(), texts);
  assert.ok(text().includes('ada@example.test (you)'));
  assert.ok(!text().includes('Leave this household'));
});

test('after leaving, the old household is gone even when nothing more can be read', async () => {
  const server = smallServer({ household: BOBS, feedings: [bottleFeeding({})] });
  const texts = new Map([['chosen_baby_id', BABY.id]]);
  const send: typeof fetch = async (url, init) => {
    const reply = await server.send(url, init);
    if (init?.method === 'POST') server.failure = offline;
    return reply;
  };
  const { text, press } = await openScreen(both, {
    token: 'token-1',
    server: { requests: server.requests, send },
    storage: memoryStorage(texts),
  });
  await press('Leave this household');
  await press('Yes, leave');
  assertNothingOfTheOld(text(), texts);
  assert.ok(text().includes('cannot be reached'));
});

test('an answer about the old household that arrives late is not shown', async () => {
  const server = smallServer({ household: BOBS });
  let deliver = () => {};
  let is_slow = false;
  const send: typeof fetch = async (url, init) => {
    // Answered at once, from what the server holds now, and delivered when let go.
    const reply = await server.send(url, init);
    if (is_slow && String(url).endsWith('/api/babies')) {
      is_slow = false;
      await new Promise<void>((resolve) => (deliver = resolve));
    }
    return reply;
  };
  const { text, press, passTime, catchUp } = await openScreen(settings, {
    token: 'token-1',
    server: { requests: server.requests, send },
  });
  is_slow = true;
  await passTime(30_000);
  await press('Leave this household');
  await press('Yes, leave');
  deliver();
  await catchUp();
  assert.ok(!text().includes(BABY.name));
});

test('a caregiver removed by the owner sees their new household, with nothing of the old', async () => {
  const { text, passTime, server, texts } = await open(BOBS, both);
  assert.ok(text().includes(BABY.name));
  moveToFreshHousehold(server.kept);
  await passTime(30_000);
  assertNothingOfTheOld(text(), texts);
});

test('a removal seen only in the household drops what else had been read', async () => {
  const server = smallServer({ household: BOBS, feedings: [bottleFeeding({})] });
  const texts = new Map([['chosen_baby_id', BABY.id]]);
  let is_household_only = false;
  const send: typeof fetch = async (url, init) => {
    if (is_household_only && !String(url).endsWith('/api/household')) throw offline();
    return server.send(url, init);
  };
  const { text, passTime } = await openScreen(both, {
    token: 'token-1',
    server: { requests: server.requests, send },
    storage: memoryStorage(texts),
  });
  moveToFreshHousehold(server.kept);
  is_household_only = true;
  await passTime(30_000);
  assertNothingOfTheOld(text(), texts);
});

test('a removal seen only in the babies drops what else had been read', async () => {
  const server = smallServer({ household: BOBS, feedings: [bottleFeeding({})] });
  const texts = new Map([['chosen_baby_id', BABY.id]]);
  let is_babies_only = false;
  const send: typeof fetch = async (url, init) => {
    if (is_babies_only && !String(url).endsWith('/api/babies')) throw offline();
    return server.send(url, init);
  };
  const { text, passTime } = await openScreen(both, {
    token: 'token-1',
    server: { requests: server.requests, send },
    storage: memoryStorage(texts),
  });
  assertAllOfTheOld(text());
  moveToFreshHousehold(server.kept);
  is_babies_only = true;
  await passTime(30_000);
  assertNothingOfTheOld(text(), texts);
});

/** Home and settings, where nothing asked after the leaving is ever answered. */
async function openUnansweredAfterLeaving() {
  const server = smallServer({ household: BOBS, feedings: [bottleFeeding({})] });
  const texts = new Map([['chosen_baby_id', BABY.id]]);
  const send: typeof fetch = async (url, init) => {
    const reply = await server.send(url, init);
    if (init?.method === 'POST') server.hold();
    return reply;
  };
  const screens = await openScreen(both, {
    token: 'token-1',
    server: { requests: server.requests, send },
    storage: memoryStorage(texts),
  });
  return { texts, ...screens };
}

test('after leaving, what was read is dropped before anything new is answered', async () => {
  const { text, press, catchUp, texts } = await openUnansweredAfterLeaving();
  assertAllOfTheOld(text());
  await press('Leave this household');
  await press('Yes, leave');
  await catchUp();
  assertNothingOfTheOld(text(), texts);
});

test('after leaving, a screen that is not looked at drops what it had read', async () => {
  const { text, press, setFocused, catchUp, texts } = await openUnansweredAfterLeaving();
  assertAllOfTheOld(text());
  await setFocused(false);
  await press('Leave this household');
  await press('Yes, leave');
  await catchUp();
  assertNothingOfTheOld(text(), texts);
});

test('a device opened after a removal forgets the baby it had switched to', async () => {
  const server = smallServer({ babies: [] });
  const texts = new Map([['chosen_baby_id', BABY.id]]);
  await openScreen(createElement(HomeScreen), {
    token: 'token-1',
    server,
    storage: memoryStorage(texts),
  });
  assert.equal(texts.get('chosen_baby_id'), undefined);
});
