import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createElement } from 'react';

import {
  BABY,
  bottleFeeding,
  breastTimer,
  diaper,
  feedingSchedule,
  offline,
  OPENED_AT_MS,
  openScreen,
  pumping,
  pumpingTimer,
  smallServer,
} from '../testing/index.ts';
import { HomeScreen } from './index.ts';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const TWIN = { ...BABY, id: '55555555-5555-4555-8555-555555555555', name: 'Mockling' };
const ago = (duration_ms: number) => ({ occurred_at_ms: OPENED_AT_MS - duration_ms });

/** It is 3:10 am on Friday 2 January. */
async function openHome(kept: Parameters<typeof smallServer>[0] = {}) {
  const server = smallServer(kept);
  const opened = await openScreen(createElement(HomeScreen), { token: 'token-1', server });
  await opened.catchUp();
  return { server, ...opened };
}

const FED = {
  feeding_schedules: [feedingSchedule({ volume_ml: 60 })],
  feedings: [bottleFeeding({ volume_ml: 60, ...ago(2 * HOUR_MS) })],
};

test('a calm moment: the next feeding, the amount if fed now, and the last of each diaper', async () => {
  const wet = diaper(ago(45 * MINUTE_MS));
  const dirty = { is_wet: false, is_dirty: true, ...ago(150 * MINUTE_MS) };
  const { text } = await openHome({
    ...FED,
    diapers: [wet, diaper({ id: TWIN.id, ...dirty })],
    pumpings: [pumping({ left_volume_ml: 50, right_volume_ml: 60, ...ago(90 * MINUTE_MS) })],
  });
  assert.match(text(), /Testling last ate 2 h ago, at 1:10 am: 60 ml of formula/);
  assert.match(text(), /Next feeding 60 ml at 4:10 am, in\s1\sh If fed now 40 ml after 2 h/);
  assert.match(text(), /Last wet 45 min ago 2:25 am Last dirty 2 h 30 min ago 12:40 am/);
  assert.match(text(), /Today 1 feeding, 60 ml from bottles\s+2 diapers, 1 wet and 1 dirty/);
  assert.match(text(), /Pumping 110 ml, 1 h 30 min ago\s+1 pumping, 110 ml today/);
  assert.ok(!text().includes('No wet diaper'));
});

test('once the next feeding is due its place says when it was, and the amount for now grows', async () => {
  const { text, passTime } = await openHome(FED);
  await passTime(HOUR_MS - 1);
  assert.match(text(), /Next feeding 60 ml at 4:10 am, in\s1\smin/);
  await passTime(1);
  assert.match(text(), /Next feeding 60 ml was due at 4:10 am If fed now 60 ml after 3 h/);
  await passTime(70 * MINUTE_MS);
  assert.match(text(), /Next feeding 60 ml was due at 4:10 am If fed now 83 ml after 4 h 10 min/);
});

test('with a schedule and no feeding there is an amount for now and no time yet', async () => {
  const { text } = await openHome({ feeding_schedules: FED.feeding_schedules });
  assert.match(text(), /Next feeding 60 ml no time yet If fed now 60 ml the feeding amount/);
});

test('without a schedule there is no next feeding and no amount', async () => {
  const { text } = await openHome({ feedings: FED.feedings });
  assert.ok(text().includes('2 h ago'));
  assert.ok(!text().includes('Next feeding') && !text().includes('If fed now'));
});

test('the wet flag shows after 6 hours in place of the last wet diaper, and goes with a wet one', async () => {
  const { text, passTime, press } = await openHome({ diapers: [diaper(ago(6 * HOUR_MS))] });
  assert.match(text(), /Last wet 6 h ago 9:10 pm/);
  await passTime(1);
  assert.match(text(), /! No wet diaper for 6 h last at 9:10 pm/);
  assert.ok(!text().includes('Last wet'));
  await passTime(HOUR_MS);
  assert.ok(text().includes('No wet diaper for 7 h'));
  await press('Dirty');
  assert.ok(text().includes('No wet diaper for 7 h'));
  await press('Wet');
  assert.ok(!text().includes('No wet diaper'));
  assert.match(text(), /Last wet just now/);
});

test('a long time since a dirty diaper is said with its weekday, and never flagged', async () => {
  const dirty = diaper({ id: TWIN.id, is_wet: false, is_dirty: true, ...ago(51 * HOUR_MS) });
  const { text } = await openHome({ diapers: [dirty, diaper(ago(HOUR_MS))] });
  assert.match(text(), /Last dirty 2 days 3 h ago Wed/);
  assert.ok(!text().includes('!'));
});

test('with no diaper logged both places say so, and nothing is flagged', async () => {
  const { text } = await openHome();
  assert.match(text(), /Last wet None in the last 7 days Last dirty None in the last 7 days/);
  assert.ok(!text().includes('!'));
});

test('dirty diapers and no wet one for days are flagged without a time', async () => {
  const dirty = diaper({ is_wet: false, is_dirty: true, ...ago(2 * DAY_MS) });
  const { text } = await openHome({ diapers: [dirty] });
  assert.match(text(), /! No wet diaper in the last 7 days Last dirty 2 days ago Wed/);
});

test('the names are there to switch between two babies, and left out for one', async () => {
  const one = await openHome();
  assert.ok(!one.text().includes('Mockling'));
  assert.throws(() => one.button('Testling'));
  const two = await openHome({ babies: [BABY, TWIN], feedings: FED.feedings });
  assert.equal(two.button('Testling')['aria-checked'], true);
  assert.equal(two.button('Mockling')['aria-checked'], false);
  await two.press('Mockling');
  assert.equal(two.button('Mockling')['aria-checked'], true);
  assert.ok(two.text().includes('No feeding in the last 7 days'));
});

test('More leads to everything that left the screen, and closes', async () => {
  const { text, links, press } = await openHome(FED);
  assert.deepEqual(links(), []);
  await press('More');
  const paths = links().map(({ href }) => href);
  assert.deepEqual(paths, [
    '/log-pumping',
    '/log-breast-feeding',
    '/log-weigh-in',
    '/feeding-schedule',
    '/day',
    '/settings',
  ]);
  assert.ok(text().includes('Feeding amount 60 ml, 480 ml a day in 8 feedings'));
  assert.ok(text().includes('Goes up 4 ml on Mon and Thu'));
  await press('Close');
  assert.deepEqual(links(), []);
});

test('the bar’s other buttons stay while a timer runs or a press has failed', async () => {
  const { text, press, button, server } = await openHome({
    breast_timers: [breastTimer({})],
    pumping_timers: [pumpingTimer({})],
  });
  for (const label of ['Stop', 'Switch to right', 'Bottle', 'Wet', 'More', 'Stop pumping']) {
    assert.ok(button(label), label);
  }
  assert.throws(() => button('Left'));
  server.failure = offline;
  await press('Wet');
  assert.ok(text().includes('cannot be reached'));
  for (const label of ['Send the diaper again', 'Bottle', 'More']) assert.ok(button(label), label);
});

test('Bottle, the diapers and More work while the household cannot be read', async () => {
  const server = smallServer();
  const send: typeof fetch = async (url, init) => {
    if (String(url).includes('/feedings')) throw offline();
    return server.send(url, init);
  };
  const { isDisabled, press, links, text } = await openScreen(createElement(HomeScreen), {
    token: 'token-1',
    server: { ...server, send },
  });
  assert.ok(text().includes('Try again'));
  // A timer may be running that has not been read.
  assert.ok(isDisabled('Left') && isDisabled('Right'));
  await press('Wet');
  assert.equal(server.kept.diapers.length, 1);
  await press('More');
  assert.ok(!text().includes('Start a pumping timer'));
  assert.ok(links().some(({ href }) => href === '/settings'));
});

test('a pumping timer that could not be started is sent again from the bar', async () => {
  const { text, press, passTime, server } = await openHome();
  await press('More');
  server.failure = offline;
  await press('Start a pumping timer');
  assert.ok(!text().includes('Close'), 'More has closed');
  assert.ok(text().includes('cannot be reached'));
  await passTime(2 * MINUTE_MS);
  server.failure = undefined;
  await press('Send the start again');
  assert.deepEqual(server.writes()[1], server.writes()[0]);
  assert.ok(text().includes('Pumping, since 3:10 am') && text().includes('2:00'));
});

test('the bottle button opens the form', async () => {
  const { press, visited } = await openHome();
  await press('Bottle');
  assert.deepEqual(visited, ['push /log-bottle']);
});
