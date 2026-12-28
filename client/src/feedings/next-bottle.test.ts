import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Feeding } from '@didsheeat/shared';
import { createElement } from 'react';

import { HomeScreen } from '../home/index.ts';
import {
  bottleFeeding,
  breastFeeding,
  feedingSchedule,
  OPENED_AT_MS,
  openScreen,
  ouncesStorage,
  scheduleParts,
  smallServer,
} from '../testing/index.ts';
import { FeedingScheduleScreen, LogBottleScreen } from './index.ts';
import { countedFeedingsPerDay, countedFeedingsText, dailyAmountText } from './next-bottle.ts';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const OPENED_ON = Math.floor(OPENED_AT_MS / DAY_MS);

/** 60 ml in each of 8 feedings: 480 ml a day. */
const SCHEDULE = feedingSchedule({ volume_ml: 60 });
const fedAgo = (hours: number, feeding: Feeding = bottleFeeding({})): Feeding => ({
  ...feeding,
  id: `66666666-6666-4666-8666-${String(Math.abs(hours * 10)).padStart(12, '0')}`,
  occurred_at_ms: OPENED_AT_MS - hours * HOUR_MS,
});

/** Opens a screen for a caregiver who has chosen no units. */
async function open(
  screen: Parameters<typeof createElement>[0],
  kept: Parameters<typeof smallServer>[0],
  device: { storage?: ReturnType<typeof ouncesStorage>; utc_offset_mins?: number } = {},
) {
  const server = smallServer(kept);
  const opening = { token: 'token-1', server, ...device };
  const opened = await openScreen(createElement(screen), opening);
  await opened.catchUp();
  return { server, ...opened, ...scheduleParts(opened) };
}

test('home shows the next bottle, which grows with the time since the last feeding', async () => {
  const kept = { feeding_schedules: [SCHEDULE], feedings: [fedAgo(30), fedAgo(3)] };
  const { text, passTime } = await open(HomeScreen, kept);
  assert.match(text(), /Next feeding 60 ml .*If fed now 60 ml/);
  await passTime(HOUR_MS);
  assert.match(text(), /Next feeding 60 ml .*If fed now 80 ml/);
  // With no limit after a long gap.
  await passTime(4 * HOUR_MS);
  assert.match(text(), /If fed now 160 ml/);
});

test('the next bottle counts from a breast feeding as from a bottle', async () => {
  const feedings = [fedAgo(6), fedAgo(1.5, breastFeeding({}))];
  const { text } = await open(HomeScreen, { feeding_schedules: [SCHEDULE], feedings });
  assert.match(text(), /If fed now 30 ml/);
});

test('with no feeding to count from, the next bottle is the feeding amount', async () => {
  const { text } = await open(HomeScreen, { feeding_schedules: [SCHEDULE] });
  assert.match(text(), /If fed now 60 ml/);
});

test('home says what the day comes to, and no next bottle without a schedule', async () => {
  const scheduled = await open(HomeScreen, { feeding_schedules: [SCHEDULE] });
  await scheduled.press('More');
  assert.ok(scheduled.text().includes('480 ml a day in 8 feedings'));
  const ten = feedingSchedule({ volume_ml: 60, feedings_per_day: 10 });
  const fed = await open(HomeScreen, { feeding_schedules: [ten], feedings: [fedAgo(3)] });
  await fed.press('More');
  assert.ok(fed.text().includes('600 ml a day in 10 feedings'));
  assert.match(fed.text(), /If fed now 75 ml/);
  const unscheduled = await open(HomeScreen, { feedings: [fedAgo(3)] });
  await unscheduled.press('More');
  assert.ok(!unscheduled.text().includes('If fed now'));
  assert.ok(!unscheduled.text().includes('a day in'));
});

test('home counts the feedings a day once each of the last three days has one', async () => {
  // The screen opens at 3:10 am, so these are one, two and three days before.
  const three_days = [fedAgo(60), fedAgo(52), fedAgo(50), fedAgo(28), fedAgo(12), fedAgo(10)];
  const counted = await open(HomeScreen, { feeding_schedules: [SCHEDULE], feedings: three_days });
  await counted.press('More');
  assert.ok(counted.text().includes('2 feedings a day over the last 3 days'));
  // Today's are not counted, and the day amount stays as the caregiver chose.
  const today = await open(HomeScreen, {
    feeding_schedules: [SCHEDULE],
    feedings: [...three_days, fedAgo(2), fedAgo(1)],
  });
  await today.press('More');
  assert.ok(today.text().includes('2 feedings a day over the last 3 days'));
  assert.ok(today.text().includes('480 ml a day in 8 feedings'));
  const two_days = await open(HomeScreen, {
    feeding_schedules: [SCHEDULE],
    feedings: three_days.slice(2),
  });
  await two_days.press('More');
  assert.ok(!two_days.text().includes('over the last 3 days'));
});

test('the feedings counted are a day’s share to a tenth, or nothing with a day missing', () => {
  const days = (counts: number[]) =>
    counts.flatMap((count, days_ago) => Array<number>(count).fill(OPENED_ON - days_ago));
  assert.equal(countedFeedingsPerDay(days([5, 8, 9, 9]), OPENED_ON), 8.7);
  assert.equal(countedFeedingsPerDay(days([0, 10, 10, 10, 30]), OPENED_ON), 10);
  assert.equal(countedFeedingsPerDay(days([0, 1, 1, 1]), OPENED_ON), 1);
  assert.equal(countedFeedingsPerDay(days([9, 8, 0, 8]), OPENED_ON), undefined);
  assert.equal(countedFeedingsPerDay(days([9, 8, 8]), OPENED_ON), undefined);
  assert.equal(countedFeedingsPerDay([], OPENED_ON), undefined);
  assert.equal(countedFeedingsText(8.7), '8.7 feedings a day over the last 3 days');
  assert.equal(countedFeedingsText(1), '1 feeding a day over the last 3 days');
});

test('the words for the day name one feeding as one', () => {
  const once = feedingSchedule({ volume_ml: 60, feedings_per_day: 1 });
  assert.equal(dailyAmountText(once, OPENED_ON, 'metric'), '60 ml a day in 1 feeding');
  assert.equal(dailyAmountText(SCHEDULE, OPENED_ON + 3, 'metric'), '512 ml a day in 8 feedings');
});

test('the bottle form starts with the next bottle, and with nothing just after a feeding', async () => {
  const fed = { feeding_schedules: [SCHEDULE], feedings: [fedAgo(4)] };
  const { field, press, server } = await open(LogBottleScreen, fed);
  assert.equal(field('Amount in ml').value, '80');
  await press('Formula');
  await press('Save feeding');
  assert.equal((server.kept.feedings.at(-1) as { volume_ml?: number }).volume_ml, 80);

  const just_fed = { feeding_schedules: [SCHEDULE], feedings: [fedAgo(0)] };
  const bottle = await open(LogBottleScreen, just_fed);
  assert.equal(bottle.field('Amount in ml').value, '');
});

test('the next bottle is in ounces for a caregiver who chose them', async () => {
  // 120 ml, which is not a round number of ounces.
  const fed = { feeding_schedules: [SCHEDULE], feedings: [fedAgo(6)] };
  const home = await open(HomeScreen, fed, { storage: ouncesStorage() });
  await home.press('More');
  assert.match(home.text(), /If fed now 4\.06 oz/);
  assert.ok(home.text().includes('16.23 oz a day in 8 feedings'));
  const bottle = await open(LogBottleScreen, fed, { storage: ouncesStorage() });
  assert.equal(bottle.field('Amount in oz').value, '4.06');
});

test('the schedule form starts with 8 feedings a day, and shows and saves the baby’s own', async () => {
  const first = await open(FeedingScheduleScreen, {});
  assert.equal(first.shown('feedings'), '8 feedings');
  await first.openPart('feedings');
  assert.equal(first.field('Feedings per day').inputMode, 'numeric');

  const ten = feedingSchedule({ feedings_per_day: 10 });
  const { press, server, change, shown } = await open(FeedingScheduleScreen, {
    feeding_schedules: [ten],
  });
  assert.equal(shown('feedings'), '10 feedings');
  await change('feedings', '12');
  await press('Save schedule');
  assert.equal(server.kept.feeding_schedules[0]?.feedings_per_day, 12);
});

test('feedings a day that are not a whole number from 1 to 24 are not sent', async () => {
  const { text, press, server, change, shown } = await open(FeedingScheduleScreen, {
    feeding_schedules: [SCHEDULE],
  });
  for (const wrong of ['', 'lots', '0', '7.5', '25']) {
    await change('feedings', wrong);
    assert.ok(text().includes('Enter the feedings per day as a whole number, up to 24.'), wrong);
  }
  await press('Leave it as it was');
  assert.equal(shown('feedings'), '8 feedings');
  assert.deepEqual(server.writes(), []);
  await change('feedings', '24');
  await press('Save schedule');
  assert.equal(server.kept.feeding_schedules[0]?.feedings_per_day, 24);
});

test('the days counted are the caregiver’s own, not those of UTC', async () => {
  // Late on Thursday in New York. Monday's feeding there was on Monday in UTC too, at 11:10 pm,
  // which leaves Tuesday without one in UTC.
  const feedings = [fedAgo(76), fedAgo(50), fedAgo(26)];
  const kept = { feeding_schedules: [SCHEDULE], feedings };
  const { text, press } = await open(HomeScreen, kept, { utc_offset_mins: -300 });
  await press('More');
  assert.ok(text().includes('1 feeding a day over the last 3 days'));
});

test('the bottle form counts from a feeding of days ago, as home does', async () => {
  const fed = { feeding_schedules: [SCHEDULE], feedings: [fedAgo(30)] };
  const { field } = await open(LogBottleScreen, fed);
  assert.equal(field('Amount in ml').value, '600');
});

test('a feeding logged by a clock that is ahead counts as just now', async () => {
  const fed = { feeding_schedules: [SCHEDULE], feedings: [fedAgo(-1)] };
  const { field } = await open(LogBottleScreen, fed);
  assert.equal(field('Amount in ml').value, '');
  const home = await open(HomeScreen, fed);
  assert.match(home.text(), /If fed now 0 ml/);
});
