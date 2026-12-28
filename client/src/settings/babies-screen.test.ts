import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Household } from '@didsheeat/shared';
import { createElement } from 'react';

import { FeedingScheduleScreen } from '../feedings/index.ts';
import {
  BABY,
  feedingSchedule,
  HOUSEHOLD,
  memoryStorage,
  offline,
  openScreen,
  smallServer,
} from '../testing/index.ts';
import { BabiesScreen } from './index.ts';

const TWIN = {
  ...BABY,
  id: '55555555-5555-4555-8555-555555555555',
  name: 'Mockling',
  date_of_birth: '2026-01-14',
  sex: 'male' as const,
};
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
const HOW_TO_DELETE = 'To delete a baby, open its name, dates and sex.';

async function openBabies(server = smallServer({ babies: [BABY, TWIN] })) {
  const texts = new Map([['chosen_baby_id', BABY.id]]);
  const storage = memoryStorage(texts);
  const opened = await openScreen(createElement(BabiesScreen), {
    token: 'token-1',
    server,
    storage,
  });
  await opened.catchUp();
  return { server, texts, storage, ...opened };
}

test('each baby leads to its details, with what is known of it', async () => {
  const { text, links } = await openBabies();
  assert.deepEqual(
    links().map(({ href }) => href),
    ['/settings', `/baby?id=${BABY.id}`, `/baby?id=${TWIN.id}`],
  );
  assert.match(text(), /Testling Name, dates and sex No dates or sex yet/);
  assert.match(text(), /Mockling Name, dates and sex Born 2026-01-14, male/);
});

test('what is known of a baby is said without what is missing', async () => {
  const words = async (changed: Partial<typeof BABY>) =>
    (await openBabies(smallServer({ babies: [{ ...BABY, ...changed }] }))).text();
  assert.match(await words({ sex: 'female' }), /and sex Female › Feeding/);
  assert.match(await words({ due_date: '2026-02-20' }), /and sex Due 2026-02-20 › Feeding/);
  assert.match(
    await words({ date_of_birth: '2026-01-14', due_date: '2026-02-20' }),
    /and sex Born 2026-01-14, due 2026-02-20 › Feeding/,
  );
});

test('a baby’s feeding schedule opens for that baby, whichever was looked at', async () => {
  const feeding_schedules = [feedingSchedule({ baby_id: BABY.id, volume_ml: 60 })];
  const server = smallServer({ babies: [BABY, TWIN], feeding_schedules });
  const { text, press, visited, texts, storage } = await openBabies(server);
  assert.ok(text().includes('60 ml, 480 ml a day in 8 feedings'));
  await press('None yet');
  assert.equal(texts.get('chosen_baby_id'), TWIN.id);
  assert.deepEqual(visited, ['push /feeding-schedule']);

  const schedule = await openScreen(createElement(FeedingScheduleScreen), {
    token: 'token-1',
    server,
    storage,
  });
  await schedule.catchUp();
  assert.ok(schedule.text().includes('Feeding schedule for Mockling'));
});

test('the feeding schedule is a button, which a keyboard can press, and has no address', async () => {
  const { button, links } = await openBabies(smallServer());
  assert.equal(button('Feeding schedule').accessibilityRole, 'button');
  assert.ok(!links().some(({ href }) => href === '/feeding-schedule'));
});

test('each row is heard with the name of its baby and all that it shows', async () => {
  const { button } = await openBabies();
  assert.equal(
    button('Born 2026-01-14, male')['aria-label'],
    'Name, dates and sex for Mockling. Born 2026-01-14, male',
  );
  assert.equal(button('No dates or sex yet')['aria-label']?.includes('for Testling'), true);
  assert.equal(button('None yet')['aria-label'], 'Feeding schedule for Testling. None yet');
});

test('adding a baby is offered to the owner and to another caregiver', async () => {
  for (const household of [HOUSEHOLD, BOBS]) {
    const { press, visited } = await openBabies(smallServer({ household }));
    await press('Add a baby');
    assert.deepEqual(visited, ['push /baby']);
  }
});

test('only the owner is told how to delete a baby, and only when there is one', async () => {
  assert.ok((await openBabies()).text().includes(HOW_TO_DELETE));
  const bobs = await openBabies(smallServer({ household: BOBS }));
  assert.ok(bobs.text().includes('Name, dates and sex'));
  assert.ok(!bobs.text().includes(HOW_TO_DELETE));
  const none = await openBabies(smallServer({ babies: [] }));
  assert.ok(none.text().includes('No baby yet.'));
  assert.ok(!none.text().includes(HOW_TO_DELETE));
});

test('the babies say that they are loading, and are read again on a press', async () => {
  const server = smallServer();
  const release = server.hold();
  const { text, press, catchUp, button } = await openBabies(server);
  assert.ok(text().includes('Loading…') && button('Add a baby'));
  server.failure = offline;
  release();
  await catchUp();
  assert.equal(text().split('cannot be reached').length - 1, 1);
  assert.ok(!text().includes('Loading…') && button('Add a baby'));
  server.failure = undefined;
  await press('Try again');
  await catchUp();
  assert.ok(text().includes('Testling') && !text().includes('cannot be reached'));
});

test('a schedule that cannot be read is not taken for none', async () => {
  const server = smallServer();
  const send: typeof fetch = async (url, init) => {
    if (String(url).includes('feeding-schedules')) throw offline();
    return server.send(url, init);
  };
  const { text, press, visited } = await openBabies({ ...server, send });
  assert.ok(text().includes('cannot be reached'));
  assert.ok(!text().includes('None yet'));
  await press('Feeding schedule');
  assert.deepEqual(visited, ['push /feeding-schedule']);
});
