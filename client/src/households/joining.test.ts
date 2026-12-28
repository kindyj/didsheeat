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
  offline,
  openScreen,
  refusal,
  smallServer,
} from '../testing/index.ts';
import { AcceptInvitationScreen, HouseholdScreen } from './index.ts';

const WARNING = 'Joining this one deletes it.';
const BOB = {
  id: '3f1b7a52-0c5e-4d0c-9c0b-2a7d5a3e9f10',
  email: 'bob@example.test',
  joined_at_ms: 2,
};
const EARLIER: Household = { ...HOUSEHOLD, caregivers: [...HOUSEHOLD.caregivers, BOB] };
const JOINED: Household = { ...HOUSEHOLD, id: '5a1e9c1d-2b7f-4f63-8a4e-9d0b7c3e1f88' };
const JOINED_BABY = { ...BABY, id: '9e4c1b7a-3d2f-4a86-b5c0-7f1e2d3c4b5a', name: 'Robin' };
const EARLIER_WORDS = [BABY.name, BOB.email, '118 ml'];

/** Several screens read at once, and one turn of the event loop does not always answer them all. */
async function catchUpUntil({ catchUp }: { catchUp: () => Promise<void> }, isDone: () => boolean) {
  for (let turn = 0; turn < 50 && !isDone(); turn += 1) await catchUp();
}

/**
 * The join screen, with home, settings and the household open behind it on the earlier household. `refused` is
 * answered to the first tries to join. Once joined, no read is answered until `release`.
 */
async function openBehindJoining(...refused: (Response | Error)[]) {
  const server = smallServer({ household: EARLIER, feedings: [bottleFeeding({})] });
  const texts = new Map([['chosen_baby_id', BABY.id]]);
  let release = () => {};
  const send: typeof fetch = async (url, init) => {
    if (!String(url).endsWith('/api/invitations/accept')) return server.send(url, init);
    const reply = refused.shift();
    if (reply instanceof Error) throw reply;
    if (reply) return reply;
    Object.assign(server.kept, { household: JOINED, babies: [JOINED_BABY], feedings: [] });
    release = server.hold();
    return Response.json(JOINED);
  };
  const screens = await openScreen(
    createElement(
      Fragment,
      null,
      createElement(HomeScreen),
      createElement(SettingsScreen),
      createElement(HouseholdScreen),
      createElement(AcceptInvitationScreen),
    ),
    {
      fragment: 'token=link-1',
      token: 'token-1',
      server: { requests: server.requests, send },
      storage: memoryStorage(texts),
    },
  );
  await catchUpUntil(screens, () => isEarlierShown(screens.text()));
  return { texts, release: () => release(), ...screens };
}

const isEarlierShown = (words: string) => EARLIER_WORDS.every((part) => words.includes(part));

const assertEarlierShown = (words: string, texts: Map<string, string>) => {
  for (const earlier of EARLIER_WORDS) assert.ok(words.includes(earlier), earlier);
  assert.equal(texts.get('chosen_baby_id'), BABY.id);
};

async function assertOnlyJoinedShown(screens: Awaited<ReturnType<typeof openBehindJoining>>) {
  const { text, texts, visited, setFocused, release } = screens;
  const assertNoneOfTheEarlier = () => {
    for (const earlier of EARLIER_WORDS) assert.ok(!text().includes(earlier), earlier);
    assert.notEqual(texts.get('chosen_baby_id'), BABY.id);
  };
  assert.deepEqual(visited, ['replace /']);
  assertNoneOfTheEarlier();
  await setFocused(true);
  release();
  await catchUpUntil(screens, () => text().includes(JOINED_BABY.name));
  assert.ok(text().includes(JOINED_BABY.name));
  assertNoneOfTheEarlier();
}

test('after joining, the screens behind show nothing of the earlier household', async () => {
  const screens = await openBehindJoining();
  assertEarlierShown(screens.text(), screens.texts);
  await screens.setFocused(false);
  await screens.press('Join');
  await screens.catchUp();
  await assertOnlyJoinedShown(screens);
});

test('after deleting to join, the screens behind show nothing of the earlier household', async () => {
  const screens = await openBehindJoining(refusal(409, WARNING));
  await screens.setFocused(false);
  await screens.press('Join');
  assertEarlierShown(screens.text(), screens.texts);
  await screens.catchUp();
  await screens.press('Delete it and join');
  await screens.catchUp();
  await assertOnlyJoinedShown(screens);
});

test('a join that is refused or gets no answer leaves the earlier household shown', async () => {
  const screens = await openBehindJoining(
    refusal(403, 'Make another caregiver its owner first.'),
    offline(),
    refusal(409, WARNING),
    refusal(403, 'Make another caregiver its owner first.'),
    offline(),
  );
  await screens.setFocused(false);
  for (const label of ['Join', 'Join', 'Join', 'Delete it and join', 'Delete it and join']) {
    await screens.press(label);
    await screens.catchUp();
    assertEarlierShown(screens.text(), screens.texts);
  }
  assert.deepEqual(screens.visited, []);
});
