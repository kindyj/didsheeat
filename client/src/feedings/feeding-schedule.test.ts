import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createElement } from 'react';

import { HomeScreen } from '../home/index.ts';
import {
  BABY,
  bottleFeeding,
  feedingSchedule,
  memoryStorage,
  offline,
  OPENED_AT_MS,
  openScreen,
  smallServer,
} from '../testing/index.ts';
import { EditFeeding, FeedingScheduleScreen, LogBottleScreen } from './index.ts';
import { describeSchedule } from './schedule-words.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const OPENED_ON = Math.floor(OPENED_AT_MS / DAY_MS);
const TWIN = { ...BABY, id: '55555555-5555-4555-8555-555555555555', name: 'Mockling' };

/** Opens a screen for a caregiver who chose millilitres. */
async function open(
  screen: Parameters<typeof createElement>[0],
  server = smallServer({ feeding_schedules: [feedingSchedule({})] }),
) {
  const storage = memoryStorage(new Map([['display_units', 'metric']]));
  const opened = await openScreen(createElement(screen), { token: 'token-1', server, storage });
  await opened.catchUp();
  return { server, ...opened };
}
const withSchedule = (changed: Parameters<typeof feedingSchedule>[0]) =>
  smallServer({ feeding_schedules: [feedingSchedule(changed)] });

test('home shows the feeding amount, and the next one from midnight on the day it goes up', async () => {
  const { text, passTime } = await open(HomeScreen);
  assert.match(text(), /Feeding amount\s*100 ml\s*Goes up 4 ml on Mon and Thu/);
  await passTime(2 * DAY_MS);
  assert.match(text(), /Feeding amount\s*100 ml/);
  await passTime(DAY_MS);
  assert.match(text(), /Feeding amount\s*104 ml/);
});

test('home shows the schedule of the baby looked at, and nothing without one', async () => {
  const babies = [BABY, TWIN];
  const feeding_schedules = [feedingSchedule({ baby_id: TWIN.id, volume_ml: 60 })];
  const { text, press, links } = await open(HomeScreen, smallServer({ babies, feeding_schedules }));
  assert.ok(!text().includes('Feeding amount'));
  assert.ok(JSON.stringify(links()).includes('/feeding-schedule'));
  await press('Mockling');
  assert.match(text(), /Feeding amount\s*60 ml/);
});

test('the words say how far the schedule goes, and when it does not go up', () => {
  const words = (changed: Parameters<typeof feedingSchedule>[0], day = OPENED_ON) =>
    describeSchedule(feedingSchedule(changed), day, 'metric');
  assert.equal(words({ maximum_volume_ml: 104 }), 'Goes up 4 ml on Mon and Thu, to at most 104 ml');
  assert.equal(words({ maximum_volume_ml: 104 }, OPENED_ON + 3), 'At its maximum');
  assert.equal(words({ is_paused: true }), 'Paused');
  assert.equal(words({ step_weekdays: ['friday'] }), 'Goes up 4 ml on Fri');
  assert.equal(
    words({ step_weekdays: ['friday', 'monday', 'sunday'] }),
    'Goes up 4 ml on Sun, Mon and Fri',
  );
  const every_day = [
    ...(['sunday', 'monday', 'tuesday', 'wednesday'] as const),
    ...(['thursday', 'friday', 'saturday'] as const),
  ];
  assert.equal(words({ step_weekdays: every_day }), 'Goes up 4 ml every day');
});

test('the bottle form starts with today’s amount, which is saved as it stands', async () => {
  const server = withSchedule({ set_at_ms: OPENED_AT_MS - 7 * DAY_MS });
  const { field, press } = await open(LogBottleScreen, server);
  assert.equal(field('Amount in ml').value, '108');
  await press('Formula');
  await press('Save feeding');
  assert.equal((server.kept.feedings[0] as { volume_ml?: number }).volume_ml, 108);
});

test('the caregiver can change the amount before saving, or clear it', async () => {
  const { field, type, press, server } = await open(LogBottleScreen);
  await type('Amount in ml', '');
  assert.equal(field('Amount in ml').value, '');
  await type('Amount in ml', '80');
  await press('Formula');
  await press('Save feeding');
  assert.equal((server.kept.feedings[0] as { volume_ml?: number }).volume_ml, 80);
});

test('an amount that arrives late is filled in, unless something was typed first', async () => {
  for (const typed of [undefined, '80']) {
    const server = smallServer({ feeding_schedules: [feedingSchedule({})] });
    let is_schedule_reachable = false;
    const send: typeof fetch = async (url, init) => {
      if (String(url).includes('feeding-schedules') && !is_schedule_reachable) throw offline();
      return server.send(url, init);
    };
    const { field, type, passTime, catchUp } = await open(LogBottleScreen, { ...server, send });
    assert.equal(field('Amount in ml').value, '');
    if (typed) await type('Amount in ml', typed);
    is_schedule_reachable = true;
    await passTime(30_000);
    await catchUp();
    assert.equal(field('Amount in ml').value, typed ?? '100');
  }
});

test('the amount in an open bottle form stays, whatever becomes of the schedule', async () => {
  const { field, passTime, catchUp, server } = await open(LogBottleScreen);
  server.kept.feeding_schedules = [feedingSchedule({ volume_ml: 60 })];
  await passTime(30_000);
  await catchUp();
  assert.equal(field('Amount in ml').value, '100');
});

test('a bottle that is edited keeps its own amount', async () => {
  const feeding = bottleFeeding({ volume_ml: 70 });
  const { field } = await open(() => createElement(EditFeeding, { feeding, onDone: () => {} }));
  assert.equal(field('Amount in ml').value, '70');
});

test('each twin’s bottle starts with that twin’s amount', async () => {
  const server = smallServer({
    babies: [BABY, TWIN],
    feeding_schedules: [feedingSchedule({}), feedingSchedule({ baby_id: TWIN.id, volume_ml: 60 })],
  });
  const { field, press, catchUp } = await open(LogBottleScreen, server);
  assert.equal(field('Amount in ml').value, '100');
  await press('Mockling');
  await catchUp();
  assert.equal(field('Amount in ml').value, '60');
});

test('a first schedule is set for the baby, and the caregiver goes home', async () => {
  const { type, press, server, visited } = await open(FeedingScheduleScreen, smallServer());
  await type('Feeding amount today in ml', '100');
  await type('Goes up by, in ml', '4');
  await press('Thu');
  await press('Mon');
  await press('Sat');
  await press('Sat');
  await press('Save schedule');
  const [saved] = server.writes();
  assert.ok(saved?.url.endsWith(`/api/feeding-schedules/${BABY.id}`));
  const { baby_id, ...expected } = feedingSchedule({});
  assert.equal(baby_id, BABY.id);
  assert.deepEqual(saved?.body, expected);
  assert.deepEqual(visited, ['dismissTo /']);
});

test('changing a schedule starts from today’s amount, so that no step is taken twice', async () => {
  const server = withSchedule({ set_at_ms: OPENED_AT_MS - 7 * DAY_MS, maximum_volume_ml: 150 });
  const { field, press, type } = await open(FeedingScheduleScreen, server);
  assert.equal(field('Feeding amount today in ml').value, '108');
  assert.equal(field('Goes up by, in ml').value, '4');
  assert.equal(field('Maximum in ml (optional)').value, '150');
  await press('Paused');
  await type('Maximum in ml (optional)', '');
  await press('Save schedule');
  const { baby_id, ...expected } = feedingSchedule({
    volume_ml: 108,
    is_paused: true,
    // Newer than the change it is made to.
    updated_at_ms: OPENED_AT_MS + 1,
  });
  assert.equal(baby_id, BABY.id);
  assert.deepEqual(server.writes()[0]?.body, expected);
});

test('a paused schedule goes on from its amount, with no step for the days it was paused', async () => {
  const server = withSchedule({ set_at_ms: OPENED_AT_MS - 7 * DAY_MS, is_paused: true });
  const { press } = await open(FeedingScheduleScreen, server);
  await press('Running');
  await press('Save schedule');
  const { volume_ml, set_at_ms, is_paused } = server.kept.feeding_schedules[0] ?? {};
  assert.deepEqual([volume_ml, set_at_ms, is_paused], [100, OPENED_AT_MS, false]);
});

test('a schedule saved after midnight counts from when its amount was shown or typed', async () => {
  const { press, type, passTime, server } = await open(FeedingScheduleScreen);
  await passTime(3 * DAY_MS);
  await press('Save schedule');
  const setAt = (index: number) =>
    (server.writes()[index]?.body as { set_at_ms: number }).set_at_ms;
  assert.equal(setAt(0), OPENED_AT_MS);
  await type('Feeding amount today in ml', '110');
  await passTime(DAY_MS);
  await press('Save schedule');
  assert.equal(setAt(1), OPENED_AT_MS + 3 * DAY_MS);
});

test('a schedule with something missing is not sent, and the form says what', async () => {
  const { text, type, press, server } = await open(FeedingScheduleScreen, smallServer());
  const isRefusedWith = async (words: string) => {
    await press('Save schedule');
    assert.ok(text().includes(words), words);
  };
  await isRefusedWith('Enter the feeding amount in ml, up to 2000.');
  await type('Feeding amount today in ml', '100');
  await isRefusedWith('Enter how much it goes up in ml');
  await type('Goes up by, in ml', '4');
  await isRefusedWith('Choose the days it goes up.');
  await press('Mon');
  await type('Maximum in ml (optional)', 'lots');
  await isRefusedWith('Enter the maximum in ml');
  await type('Maximum in ml (optional)', '99');
  await isRefusedWith('The maximum is less than the feeding amount.');
  assert.deepEqual(server.writes(), []);
  await type('Maximum in ml (optional)', '100');
  await press('Save schedule');
  assert.equal(server.kept.feeding_schedules[0]?.maximum_volume_ml, 100);
});

test('the form keeps what was typed when a save fails or another caregiver’s change won', async () => {
  const { field, text, type, press, passTime, server, visited } = await open(FeedingScheduleScreen);
  await type('Goes up by, in ml', '5');
  server.failure = offline;
  await press('Save schedule');
  assert.ok(text().includes('cannot be reached'));
  const newer = feedingSchedule({ updated_at_ms: OPENED_AT_MS + DAY_MS });
  server.failure = undefined;
  server.kept.feeding_schedules = [newer];
  await passTime(30_000);
  server.failure = () => Response.json(newer);
  await press('Save schedule');
  // It does not pass for a change to the one read since.
  const { updated_at_ms } = server.writes().at(-1)?.body as { updated_at_ms: number };
  assert.equal(updated_at_ms, OPENED_AT_MS + 30_000);
  assert.ok(text().includes('Another caregiver has changed this feeding schedule'));
  assert.equal(field('Goes up by, in ml').value, '5');
  assert.deepEqual(visited, []);
});
