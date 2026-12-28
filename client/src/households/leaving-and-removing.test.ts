import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Household } from '@didsheeat/shared';
import { createElement, Fragment } from 'react';

import { HomeScreen } from '../home/index.ts';
import { SettingsScreen } from '../settings/index.ts';
import {
  BABY,
  bottleFeeding,
  HOUSEHOLD,
  memoryStorage,
  moveToFreshHousehold,
  offline,
  openScreen,
  refusal,
  smallServer,
} from '../testing/index.ts';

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

const settings = createElement(SettingsScreen);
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
    ...(await openScreen(screen, { token: 'token-1', server, storage })),
  };
}

const times = (words: string, part: string) => words.split(part).length - 1;
const assertAllOfTheOld = (words: string) => {
  for (const old of [BABY.name, BOB.email, '118 ml']) assert.ok(words.includes(old), old);
};
const assertNothingOfTheOld = (words: string, texts: Map<string, string>) => {
  for (const old of [BABY.name, BOB.email, '118 ml']) assert.ok(!words.includes(old), old);
  for (const kept of texts.values()) assert.ok(!kept.includes(BABY.id), 'the old baby is kept');
};

test('the owner sees Remove beside each other caregiver, and not beside their own name', async () => {
  const { text } = await open({ ...HOUSEHOLD, caregivers: [...SHARED.caregivers, CAT] });
  assert.equal(times(text(), 'Remove'), 2);
  assert.ok(text().includes(`ada@example.test (you) ${BOB.email} Remove`));
});

test('an owner who is alone is offered neither Remove nor leaving', async () => {
  const { text } = await open(HOUSEHOLD);
  assert.ok(text().includes('ada@example.test (you)'));
  assert.ok(!text().includes('Remove') && !text().includes('Make owner'));
  assert.ok(!text().includes('Leave this household'));
});

test('a caregiver who is not the owner may leave, and is not offered to remove anyone', async () => {
  const { text } = await open(BOBS);
  assert.ok(text().includes('Leave this household'));
  assert.ok(!text().includes('Remove') && !text().includes('Make owner'));
});

test('a caregiver is removed only after a confirmation that says what happens', async () => {
  const { text, press, server } = await open(SHARED);
  await press('Remove');
  assert.ok(text().includes(`Remove ${BOB.email} from this household?`));
  assert.ok(text().includes('a fresh, empty household'));
  assert.ok(text().includes('stays here'));
  await press('Keep them');
  assert.ok(!text().includes('a fresh, empty household'));
  assert.deepEqual(server.writes(), []);

  await press('Remove');
  await press('Remove them');
  const [{ method, url } = {}] = server.writes();
  const address = `https://example.test/api/household/caregivers/${BOB.id}`;
  assert.deepEqual([method, url], ['DELETE', address]);
  assert.ok(!text().includes(BOB.email));
});

test('a refused removal leaves the list as it was', async () => {
  const { text, press, server } = await open(SHARED);
  await press('Remove');
  server.failure = () => refusal(403, 'Only the owner of the household can remove others.');
  await press('Remove them');
  assert.ok(text().includes('Only the owner of the household can remove others.'));
  await press('Keep them');
  assert.ok(text().includes(`ada@example.test (you) ${BOB.email} Remove Make owner`));
});

test('an owner who tries to leave is told to hand over first, and can', async () => {
  const { text, press, server, texts } = await open(SHARED);
  await press('Leave this household');
  server.failure = () => refusal(403, HANDED_OVER_FIRST);
  await press('Yes, leave');
  assert.ok(text().includes(HANDED_OVER_FIRST));
  assert.ok(text().includes(BOB.email) && text().includes(BABY.name));
  assert.equal(texts.get('chosen_baby_id'), BABY.id);

  server.failure = undefined;
  await press('Stay in this household');
  await press('Make owner');
  assert.ok(text().includes(`Make ${BOB.email} the owner?`));
  assert.ok(text().includes('invites and removes people'));
  assert.equal(server.writes().length, 1);
  await press('Make them the owner');
  const { method, url, body } = server.writes()[1] ?? {};
  assert.deepEqual([method, url], ['PUT', 'https://example.test/api/household/owner']);
  assert.deepEqual(body, { caregiver_id: BOB.id });
  assert.ok(text().includes(`Only the owner of the household, ${BOB.email}`));
  assert.ok(!text().includes('Make owner') && !text().includes('Remove'));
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
  assert.deepEqual([method, url], ['POST', 'https://example.test/api/household/leave']);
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
