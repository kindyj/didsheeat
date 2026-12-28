import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createElement } from 'react';

import { HomeScreen } from '../home/index.ts';
import {
  breastTimer,
  offline,
  OPENED_AT_MS,
  openScreen,
  ouncesStorage,
  pumping,
  pumpingTimer,
  smallServer,
} from '../testing/index.ts';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

async function openHome(server = smallServer()) {
  const screen = createElement(HomeScreen);
  return {
    server,
    ...(await openScreen(screen, { token: 'token-1', server, storage: ouncesStorage() })),
  };
}

test('the main pumping button opens the form and starts no timer', async () => {
  const { press, links, server } = await openHome();
  await press('More');
  assert.deepEqual(links()[0], { label: 'Log a pumping', href: '/log-pumping' });
  assert.deepEqual(server.writes(), []);
  assert.deepEqual(server.kept.pumping_timers, []);
});

test('a finished pumping can be logged while a pumping timer runs', async () => {
  const { text, press, links, server } = await openHome(
    smallServer({ pumping_timers: [pumpingTimer({})] }),
  );
  await press('More');
  assert.ok(!text().includes('Start a pumping timer'));
  assert.deepEqual(links()[0], { label: 'Log a pumping', href: '/log-pumping' });
  assert.deepEqual(server.writes(), []);
});

test('a pumping timer is started, stopped, and then the amounts are asked for', async () => {
  const { text, type, press, passTime, server } = await openHome();
  await press('More');
  await press('Start a pumping timer');
  const [started] = server.writes();
  assert.match(started?.url ?? '', /\/api\/pumping-timers\/[0-9a-f-]{36}$/);
  assert.deepEqual(started?.body, {
    started_at_ms: OPENED_AT_MS,
    utc_offset_mins: 0,
    updated_at_ms: OPENED_AT_MS,
  });
  assert.ok(text().includes('Pumping, since 3:10 am'));

  await passTime(15 * MINUTE_MS);
  assert.ok(text().includes('15:00'));
  await press('Stop pumping');
  assert.equal(server.writes()[1]?.url, `${started?.url}/stop`);
  assert.deepEqual(server.writes()[1]?.body, { stopped_at_ms: OPENED_AT_MS + 15 * MINUTE_MS });

  // The stop comes first: it would replace amounts saved before it.
  assert.ok(text().includes('How much was pumped?'));
  assert.ok(!text().includes('frozen'));
  await type('Left side in oz', '2');
  await type('Right side in oz', '3');
  await type('Frozen in oz (optional)', '4');
  await press('Save changes');
  assert.equal(server.writes()[2]?.url, started?.url.replace('pumping-timers', 'pumpings'));
  assert.deepEqual(server.writes()[2]?.body, {
    left_volume_ml: 59,
    right_volume_ml: 89,
    frozen_volume_ml: 118,
    duration_secs: 15 * 60,
    occurred_at_ms: OPENED_AT_MS,
    utc_offset_mins: 0,
    note: null,
    updated_at_ms: OPENED_AT_MS + 15 * MINUTE_MS + 1,
  });
  assert.ok(text().includes('5 oz, 15 min ago'));
  assert.ok(text().includes('1 pumping, 5 oz today'));
});

test('the amounts can be left for later, on this device or another', async () => {
  const { text, press, server } = await openHome(
    smallServer({ pumping_timers: [pumpingTimer({})] }),
  );
  await press('Stop pumping');
  await press('Add the amounts later');
  assert.ok(text().includes('Not measured'));

  const other = await openHome(server);
  await other.press('Add the amounts');
  await other.type('Left side in oz', '2');
  await other.press('Save changes');
  assert.equal(server.kept.pumpings[0]?.left_volume_ml, 59);
  assert.ok(!other.text().includes('Add the amounts'));
});

test('a pumping timer another caregiver starts shows, and its later stop is not asked again', async () => {
  const { text, press, passTime, server } = await openHome();
  const timer = pumpingTimer({});
  server.kept.pumping_timers = [timer];
  await passTime(30_000);
  assert.ok(text().includes('Pumping, since 3:10 am'));

  // They stop it and save the amounts before this device has read again.
  server.kept.pumping_timers = [];
  server.kept.pumpings = [pumping({ id: timer.id, left_volume_ml: 59, right_volume_ml: 59 })];
  await press('Stop pumping');
  assert.ok(!text().includes('How much was pumped?'));
  assert.ok(text().includes('4 oz'));
  assert.equal(server.kept.pumpings[0]?.left_volume_ml, 59);
});

test('a stop that failed is sent again with the time it was pressed, or taken back', async () => {
  const { text, press, passTime, server } = await openHome(
    smallServer({ pumping_timers: [pumpingTimer({})] }),
  );
  await passTime(5 * MINUTE_MS);
  server.failure = offline;
  await press('Stop pumping');
  assert.ok(text().includes('cannot be reached'));
  await press('Keep it running');
  await passTime(MINUTE_MS);
  assert.ok(text().includes('6:00'));
  await press('Stop pumping');
  server.failure = undefined;
  await passTime(10 * MINUTE_MS);
  await press('Send the stop again');
  assert.deepEqual(server.writes().at(-1)?.body, { stopped_at_ms: OPENED_AT_MS + 6 * MINUTE_MS });
});

test('a stop that failed is dropped when another caregiver changes the timer', async () => {
  const { press, passTime, server } = await openHome(
    smallServer({ pumping_timers: [pumpingTimer({})] }),
  );
  server.failure = offline;
  await press('Stop pumping');
  server.failure = undefined;
  server.kept.pumping_timers = [pumpingTimer({ updated_at_ms: OPENED_AT_MS + 1000 })];
  await passTime(5 * MINUTE_MS);
  await press('Stop pumping');
  assert.deepEqual(server.writes().at(-1)?.body, { stopped_at_ms: OPENED_AT_MS + 5 * MINUTE_MS });
});

test('a pumping timer left running for more than a day can only be given its end', async () => {
  const started_at_ms = OPENED_AT_MS - 25 * HOUR_MS;
  const { text, type, press, server } = await openHome(
    smallServer({ pumping_timers: [pumpingTimer({ started_at_ms })] }),
  );
  assert.ok(!text().includes('Stop pumping'));
  await press('When did it end?');
  await type('Time it ended', '2:30 am');
  await press('Save the end');
  assert.deepEqual(server.writes()[0]?.body, {
    stopped_at_ms: Date.parse('2026-01-01T02:30:00Z'),
  });
  assert.ok(text().includes('How much was pumped?'));
});

test('a feeding and a pumping can be timed at once', async () => {
  const { text, press, server } = await openHome(
    smallServer({ pumping_timers: [pumpingTimer({})], breast_timers: [breastTimer({})] }),
  );
  assert.ok(text().includes('Feeding on the left side') && text().includes('Pumping, since'));
  await press('Stop pumping');
  assert.ok(server.writes()[0]?.url.includes('/pumping-timers/'));
  assert.equal(server.kept.breast_timers.length, 1);
});
