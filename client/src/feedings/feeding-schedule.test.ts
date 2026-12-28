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
  scheduleParts,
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
  { utc_offset_mins = 0, display_units = 'metric' } = {},
) {
  const storage = memoryStorage(new Map([['display_units', display_units]]));
  const opening = { token: 'token-1', server, storage, utc_offset_mins };
  const opened = await openScreen(createElement(screen), opening);
  await opened.catchUp();
  const parts = scheduleParts(opened, display_units === 'us' ? 'oz' : 'ml');
  return { server, ...opened, ...parts };
}
const withSchedule = (changed: Parameters<typeof feedingSchedule>[0]) =>
  smallServer({ feeding_schedules: [feedingSchedule(changed)] });

test('home shows the feeding amount, and the next one from midnight on the day it goes up', async () => {
  const { text, passTime, press } = await open(HomeScreen);
  await press('More');
  assert.match(
    text(),
    /Feeding amount 100 ml, 800 ml a day in 8 feedings\s*Goes up 4 ml on Mon and Thu/,
  );
  await passTime(2 * DAY_MS);
  assert.match(text(), /Feeding amount\s*100 ml/);
  await passTime(DAY_MS);
  assert.match(text(), /Feeding amount\s*104 ml/);
});

test('home shows the schedule of the baby looked at, and nothing without one', async () => {
  const babies = [BABY, TWIN];
  const feeding_schedules = [feedingSchedule({ baby_id: TWIN.id, volume_ml: 60 })];
  const { text, press, links } = await open(HomeScreen, smallServer({ babies, feeding_schedules }));
  assert.ok(!text().includes('Next feeding'));
  await press('More');
  assert.ok(!text().includes('Feeding amount'));
  assert.ok(JSON.stringify(links()).includes('/feeding-schedule'));
  await press('Close');
  await press('Mockling');
  assert.match(text(), /Next feeding 60 ml/);
  await press('More');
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
  const { press, server, visited, passTime, change, pressDays } = await open(
    FeedingScheduleScreen,
    smallServer(),
  );
  await change('bottle', '100');
  await change('step', '4');
  await pressDays('Thu', 'Mon', 'Sat', 'Sat');
  await press('Save schedule');
  const [saved] = server.writes();
  assert.ok(saved?.url.endsWith(`/api/feeding-schedules/${BABY.id}`));
  const { baby_id, ...expected } = feedingSchedule({});
  assert.equal(baby_id, BABY.id);
  assert.deepEqual(saved?.body, expected);
  await passTime(1000);
  assert.deepEqual(visited, ['dismissTo /']);
});

test('changing a schedule starts from today’s amount, so that no step is taken twice', async () => {
  const server = withSchedule({ set_at_ms: OPENED_AT_MS - 7 * DAY_MS, maximum_volume_ml: 150 });
  const { press, change, shown, choosePause } = await open(FeedingScheduleScreen, server);
  assert.equal(shown('bottle'), '108 ml');
  assert.equal(shown('step'), '4 ml');
  assert.equal(shown('maximum'), '150 ml');
  await choosePause('No, paused');
  await change('maximum', '');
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
  const { press, choosePause } = await open(FeedingScheduleScreen, server);
  await choosePause('Yes, going up');
  await press('Save schedule');
  const { volume_ml, set_at_ms, is_paused } = server.kept.feeding_schedules[0] ?? {};
  assert.deepEqual([volume_ml, set_at_ms, is_paused], [100, OPENED_AT_MS, false]);
});

test('a schedule saved after midnight counts from when its amount was shown or typed', async () => {
  const shown_first = await open(FeedingScheduleScreen);
  await shown_first.passTime(3 * DAY_MS);
  await shown_first.press('Save schedule');
  assert.equal(shown_first.server.kept.feeding_schedules[0]?.set_at_ms, OPENED_AT_MS);

  const { change, press, passTime, server } = await open(FeedingScheduleScreen);
  await passTime(3 * DAY_MS);
  await change('bottle', '110');
  await passTime(DAY_MS);
  await press('Save schedule');
  assert.equal(server.kept.feeding_schedules[0]?.set_at_ms, OPENED_AT_MS + 3 * DAY_MS);
});

test('a schedule with something missing is not sent, and the words by Save say what', async () => {
  const { text, change, pressDays, press, server } = await open(
    FeedingScheduleScreen,
    smallServer(),
  );
  const isRefusedWith = async (words: string) => {
    await press('Save schedule');
    assert.ok(text().includes(words), words);
  };
  await isRefusedWith('Choose how much is in each bottle.');
  await change('bottle', '100');
  assert.ok(!text().includes('Choose how much is in each bottle.'));
  await isRefusedWith('Choose the days it goes up.');
  await pressDays('Mon');
  await isRefusedWith('Choose how much each bottle goes up by.');
  await change('step', '4');
  await change('maximum', '99');
  const clash = 'The maximum in one bottle is less than the amount in each bottle now.';
  assert.ok(text().includes(clash));
  await isRefusedWith(clash);
  assert.deepEqual(server.writes(), []);
  await change('maximum', '100');
  assert.ok(!text().includes(clash));
  await press('Save schedule');
  assert.equal(server.kept.feeding_schedules[0]?.maximum_volume_ml, 100);
});

test('the form keeps what was typed when a save fails or another caregiver’s change won', async () => {
  const { text, press, passTime, server, visited, change, shown } =
    await open(FeedingScheduleScreen);
  await change('step', '5');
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
  assert.equal(shown('step'), '5 ml');
  assert.deepEqual(visited, []);
});

test('the amount goes up at the caregiver’s midnight, not at midnight in UTC', async () => {
  // The screens open late on Thursday in New York, when it is already Friday in UTC.
  const new_york = { utc_offset_mins: -300 };
  const serverOnThursday = () =>
    withSchedule({ ...new_york, set_at_ms: OPENED_AT_MS - DAY_MS, step_weekdays: ['friday'] });

  const home = await open(HomeScreen, serverOnThursday(), new_york);
  await home.press('More');
  assert.match(home.text(), /Feeding amount\s*100 ml/);
  await home.passTime(2 * 60 * 60 * 1000);
  assert.match(home.text(), /Feeding amount\s*104 ml/);

  const bottle = await open(LogBottleScreen, serverOnThursday(), new_york);
  assert.equal(bottle.field('Amount in ml').value, '100');

  const { press, server, shown } = await open(FeedingScheduleScreen, serverOnThursday(), new_york);
  assert.equal(shown('bottle'), '100 ml');
  await press('Save schedule');
  assert.equal(server.kept.feeding_schedules[0]?.utc_offset_mins, -300);
});

test('the schedule form shows and saves the schedule of the baby looked at', async () => {
  const server = smallServer({
    babies: [BABY, TWIN],
    feeding_schedules: [feedingSchedule({}), feedingSchedule({ baby_id: TWIN.id, volume_ml: 60 })],
  });
  const { press, catchUp, shown } = await open(FeedingScheduleScreen, server);
  assert.equal(shown('bottle'), '100 ml');
  await press('Mockling');
  await catchUp();
  assert.equal(shown('bottle'), '60 ml');
  await press('Save schedule');
  const [saved] = server.writes();
  assert.ok(saved?.url.endsWith(`/api/feeding-schedules/${TWIN.id}`));
  assert.equal((saved?.body as { volume_ml: number }).volume_ml, 60);
});

test('the schedule form is not shown until the schedule has been read', async () => {
  const server = smallServer({ feeding_schedules: [feedingSchedule({})] });
  let is_schedule_reachable = false;
  const send: typeof fetch = async (url, init) => {
    if (String(url).includes('feeding-schedules') && !is_schedule_reachable) throw offline();
    return server.send(url, init);
  };
  const opened = await open(FeedingScheduleScreen, { ...server, send });
  assert.ok(opened.text().includes('cannot be reached'));
  assert.ok(!opened.text().includes('Save schedule'));
  is_schedule_reachable = true;
  await opened.passTime(30_000);
  await opened.catchUp();
  assert.equal(opened.shown('bottle'), '100 ml');
});

test('the amount and the step are shown and typed in the caregiver’s units', async () => {
  const us = { display_units: 'us' };
  // 3.5 oz, going up by a quarter of an ounce.
  const inOunces = () => withSchedule({ volume_ml: 104, step_volume_ml: 7 });
  const home = await open(HomeScreen, inOunces(), us);
  await home.press('More');
  assert.match(
    home.text(),
    /Feeding amount 3\.5 oz, .* 8 feedings\s*Goes up 0\.25 oz on Mon and Thu/,
  );
  const { press, server, change, shown } = await open(FeedingScheduleScreen, inOunces(), us);
  assert.equal(shown('bottle'), '3.5 oz');
  await change('step', '0.5');
  await press('Save schedule');
  const { volume_ml, step_volume_ml } = server.kept.feeding_schedules[0] ?? {};
  assert.deepEqual([volume_ml, step_volume_ml], [104, 15]);
});

test('every amount in the schedule form, the line on home and the bottle form are in ounces for a caregiver who chose them', async () => {
  const us = { display_units: 'us' };
  // 3.5 oz, going up by a quarter of an ounce, to at most 5 oz.
  const inOunces = () =>
    withSchedule({ volume_ml: 104, step_volume_ml: 7, maximum_volume_ml: 148 });
  const home = await open(HomeScreen, inOunces(), us);
  await home.press('More');
  assert.match(home.text(), /Goes up 0\.25 oz on Mon and Thu, to at most 5 oz/);
  const bottle = await open(LogBottleScreen, inOunces(), us);
  assert.equal(bottle.field('Amount in oz').value, '3.5');

  const { press, server, change, shown } = await open(FeedingScheduleScreen, inOunces(), us);
  assert.equal(shown('step'), '0.25 oz');
  assert.equal(shown('maximum'), '5 oz');
  await change('maximum', '6');
  await press('Save schedule');
  const { volume_ml, step_volume_ml, maximum_volume_ml } = server.kept.feeding_schedules[0] ?? {};
  assert.deepEqual([volume_ml, step_volume_ml, maximum_volume_ml], [104, 7, 177]);
});

test('a paused schedule stays paused when something else about it is changed', async () => {
  const { press, server, change } = await open(
    FeedingScheduleScreen,
    withSchedule({ is_paused: true }),
  );
  await change('step', '5');
  await press('Save schedule');
  const { step_volume_ml, is_paused } = server.kept.feeding_schedules[0] ?? {};
  assert.deepEqual([step_volume_ml, is_paused], [5, true]);
});
