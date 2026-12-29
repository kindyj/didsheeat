import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Baby } from '@didsheeat/shared';
import { createElement, Fragment } from 'react';

import { BabyScreen } from '../babies/index.ts';
import { BabiesScreen } from '../settings/index.ts';
import { BABY, memoryStorage, openScreen, smallBrowser, smallServer } from '../testing/index.ts';
import { createShownHousehold } from './shown-household.ts';

const TWIN: Baby = { ...BABY, id: '55555555-5555-4555-8555-555555555555', name: 'Mockling' };
const THIRD: Baby = { ...BABY, id: '66666666-6666-4666-8666-666666666666', name: 'Fakeling' };

/** A list of the babies and one baby's form, each reading the babies for itself. */
const two_lists = createElement(
  Fragment,
  null,
  createElement(BabiesScreen),
  createElement(BabyScreen),
);

test('an older read answered last leaves the chosen baby and the screen as they were', async () => {
  const server = smallServer({ babies: [BABY, TWIN] });
  const texts = new Map([['chosen_baby_id', BABY.id]]);
  let is_next_read_late = false;
  let answerLate = () => {};
  const send: typeof fetch = async (url, init) => {
    if (!is_next_read_late || !String(url).endsWith('/babies')) return server.send(url, init);
    is_next_read_late = false;
    // Answered as the babies are now, and delivered only when told to.
    const earlier = Response.json({ babies: server.kept.babies });
    server.kept.babies = [...server.kept.babies, THIRD];
    await new Promise<void>((resolve) => {
      answerLate = resolve;
    });
    return earlier;
  };
  const { text, type, press, passTime, catchUp, services } = await openScreen(two_lists, {
    token: 'token-1',
    server: { requests: server.requests, send },
    storage: memoryStorage(texts),
    browser: smallBrowser(`/baby?id=${BABY.id}`),
  });
  await catchUp();

  // The list's read goes first and is answered after the form's, which has the added baby.
  is_next_read_late = true;
  await passTime(30_000);
  await catchUp();
  await services.chosen_baby_id.choose(THIRD.id);
  await type('Name', 'Half typed');
  answerLate();
  await catchUp();

  assert.equal(texts.get('chosen_baby_id'), THIRD.id);
  assert.ok(text().includes(THIRD.name), 'the list shows the added baby');
  // The form still holds what was typed into it, and sends that.
  await press('Save changes');
  const [{ body } = {}] = server.writes();
  assert.equal((body as Baby).name, 'Half typed');
});

/** A read of the babies that is answered when the test says. */
function heldRead() {
  let answer: (babies: Baby[]) => void = () => {};
  const babies = new Promise<Baby[]>((resolve) => {
    answer = resolve;
  });
  return { read: () => babies, answer: (...listed: Baby[]) => answer(listed) };
}

function shownHousehold() {
  return createShownHousehold({ forgetKept: () => {}, forgetBaby: () => {} });
}

test('an older read answered last gives what the later one was answered', async () => {
  const shown = shownHousehold();
  const [older, later] = [heldRead(), heldRead()];
  const reads = [shown.readBabies(older.read), shown.readBabies(later.read)];
  later.answer(THIRD);
  await reads[1];
  older.answer(BABY);
  assert.deepEqual(await reads[0], [THIRD]);
});

test('a later read shows a change of household though an earlier one is answered first', async () => {
  const shown = shownHousehold();
  const [older, later] = [heldRead(), heldRead()];
  const reads = [shown.readBabies(older.read), shown.readBabies(later.read)];
  older.answer(BABY);
  shown.seeBabies((await reads[0]!).map(({ id }) => id));
  later.answer(THIRD);
  shown.seeBabies((await reads[1]!).map(({ id }) => id));
  assert.equal(shown.getGeneration(), 1);
});
