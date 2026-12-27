import assert from 'node:assert/strict';
import { test } from 'node:test';

import { WEEKDAYS } from '@didsheeat/shared';
import { createElement } from 'react';

import { HomeScreen } from '../home/index.ts';
import {
  BABY,
  feedingSchedule,
  memoryStorage,
  offline,
  OPENED_AT_MS,
  openScreen,
  smallServer,
} from '../testing/index.ts';
import { FeedingScheduleScreen, LogBottleScreen } from './index.ts';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const TWIN = { ...BABY, id: '55555555-5555-4555-8555-555555555555', name: 'Mockling' };

async function open(
  screen: Parameters<typeof createElement>[0],
  server = smallServer(),
  display_units = 'metric',
) {
  const storage = memoryStorage(new Map([['display_units', display_units]]));
  const opened = await openScreen(createElement(screen), { token: 'token-1', server, storage });
  await opened.catchUp();
  const chosen = (labels: string[]) =>
    labels.filter((label) => opened.button(label)['aria-checked'] === true);
  return { server, chosen, ...opened };
}
const withSchedule = (changed: Parameters<typeof feedingSchedule>[0]) =>
  smallServer({ feeding_schedules: [feedingSchedule(changed)] });

test('a baby’s first schedule starts empty and running', async () => {
  const { text, links, field, chosen } = await open(FeedingScheduleScreen);
  assert.ok(text().includes('Feeding schedule for Testling'));
  assert.ok(links().some(({ href }) => href === '/'));
  for (const label of [
    'Feeding amount today in ml',
    'Goes up by, in ml',
    'Maximum in ml (optional)',
  ]) {
    assert.equal(field(label).value, '', label);
    assert.equal(field(label).inputMode, 'decimal', label);
  }
  assert.deepEqual(chosen(DAY_LABELS), []);
  assert.deepEqual(chosen(['Running', 'Paused']), ['Running']);
  assert.ok(
    text().includes('Today’s amount stays as entered. It goes up from the next chosen day.'),
  );
});

test('the form shows which days are chosen and whether the schedule is paused', async () => {
  const { field, press, chosen } = await open(
    FeedingScheduleScreen,
    withSchedule({ is_paused: true }),
  );
  assert.equal(field('Maximum in ml (optional)').value, '');
  assert.deepEqual(chosen(DAY_LABELS), ['Mon', 'Thu']);
  assert.deepEqual(chosen(['Running', 'Paused']), ['Paused']);
  await press('Mon');
  await press('Sat');
  await press('Running');
  assert.deepEqual(chosen(DAY_LABELS), ['Thu', 'Sat']);
  assert.deepEqual(chosen(['Running', 'Paused']), ['Running']);
});

for (const [index, label] of DAY_LABELS.entries()) {
  test(`${label} in the form is the ${WEEKDAYS[index]} that is sent and that home names`, async () => {
    const { type, press, server } = await open(FeedingScheduleScreen);
    await type('Feeding amount today in ml', '100');
    await type('Goes up by, in ml', '4');
    await press(label);
    await press('Save schedule');
    assert.deepEqual(server.kept.feeding_schedules[0]?.step_weekdays, [WEEKDAYS[index]]);
    const { text } = await open(HomeScreen, server);
    assert.match(text(), new RegExp(`Goes up 4 ml on ${label}\\b`));
  });
}

test('a maximum of blanks is none, and one already set stays unless it is changed', async () => {
  const blank = await open(FeedingScheduleScreen, withSchedule({ maximum_volume_ml: 150 }));
  await blank.type('Maximum in ml (optional)', '  ');
  await blank.press('Save schedule');
  assert.equal(blank.server.kept.feeding_schedules[0]?.maximum_volume_ml, null);

  const kept = await open(FeedingScheduleScreen, withSchedule({ maximum_volume_ml: 150 }));
  await kept.press('Save schedule');
  assert.equal(kept.server.kept.feeding_schedules[0]?.maximum_volume_ml, 150);
});

test('ounces are typed for the amount, and named in what the forms ask for', async () => {
  const { text, type, press, server } = await open(FeedingScheduleScreen, smallServer(), 'us');
  await press('Save schedule');
  assert.match(text(), /Enter the feeding amount in oz, up to 67\.(?!\d)/);
  await type('Feeding amount today in oz', '4');
  await press('Save schedule');
  assert.match(text(), /Enter how much it goes up in oz, up to 67\.(?!\d)/);
  await type('Goes up by, in oz', '0.25');
  await press('Mon');
  await type('Maximum in oz (optional)', '68');
  await press('Save schedule');
  assert.match(text(), /Enter the maximum in oz, up to 67\.(?!\d)/);
  await type('Maximum in oz (optional)', '67');
  await press('Save schedule');
  assert.equal(server.kept.feeding_schedules[0]?.volume_ml, 118);

  const bottle = await open(LogBottleScreen, smallServer(), 'us');
  await bottle.press('Formula');
  await bottle.press('Save feeding');
  assert.match(bottle.text(), /Enter the amount in oz, up to 67\.(?!\d)/);
});

test('a schedule is sent once however often the button is pressed, and says so when it fails', async () => {
  const { text, press, isDisabled, catchUp, server, visited } = await open(
    FeedingScheduleScreen,
    withSchedule({}),
  );
  assert.equal(isDisabled('Save schedule'), false);
  const release = server.hold();
  await press('Save schedule');
  assert.equal(isDisabled('Save schedule'), true);
  await press('Save schedule');
  assert.deepEqual(visited, []);
  server.failure = offline;
  release();
  await catchUp();
  assert.equal(server.writes().length, 1);
  assert.ok(text().includes('cannot be reached'));
  assert.equal(isDisabled('Save schedule'), false);
});

test('the schedule screen says that it is loading, and reads again on a press', async () => {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let is_reachable = false;
  const server = withSchedule({});
  const send: typeof fetch = async (url, init) => {
    if (String(url).includes('feeding-schedules')) {
      await held;
      if (!is_reachable) throw offline();
    }
    return server.send(url, init);
  };
  const { text, press, catchUp, field } = await open(FeedingScheduleScreen, { ...server, send });
  assert.ok(text().includes('Loading…'));
  release();
  await catchUp();
  assert.ok(text().includes('cannot be reached'));
  assert.ok(!text().includes('Loading…'));
  is_reachable = true;
  await press('Try again');
  await catchUp();
  assert.equal(field('Feeding amount today in ml').value, '100');
  assert.ok(!text().includes('cannot be reached'));
  assert.ok(!text().includes('Loading…'));
});

test('a bottle for a baby with no schedule starts empty, whatever its twin has', async () => {
  const server = smallServer({
    babies: [BABY, TWIN],
    feeding_schedules: [feedingSchedule({ baby_id: TWIN.id })],
  });
  const { text, field, links } = await open(LogBottleScreen, server);
  assert.ok(text().includes('A bottle for Testling'));
  assert.ok(links().some(({ href }) => href === '/'));
  assert.equal(field('Amount in ml').value, '');
});

test('the schedule is of the instant it was opened, sent under the baby’s id', async () => {
  const { press, server } = await open(FeedingScheduleScreen, withSchedule({}));
  await press('Save schedule');
  const [saved] = server.writes();
  assert.equal(saved?.method, 'PUT');
  assert.equal(saved?.token, 'Bearer token-1');
  assert.equal((saved?.body as { set_at_ms: number }).set_at_ms, OPENED_AT_MS);
});

test('home leads to the feeding schedule by name', async () => {
  const { links } = await open(HomeScreen);
  const link = links().find(({ href }) => href === '/feeding-schedule');
  assert.equal(link?.label, 'Feeding schedule');
});
