import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createElement } from 'react';

import {
  BABY,
  bottleFeeding,
  breastFeeding,
  breastTimer,
  memoryStorage,
  offline,
  OPENED_AT_MS,
  openScreen,
  refusal,
  smallServer,
} from '../testing/index.ts';
import { HomeScreen } from './index.ts';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const OTHER_BABY = { ...BABY, id: '55555555-5555-4555-8555-555555555555', name: 'Mockling' };

async function openHome(server = smallServer(), storage = memoryStorage()) {
  const screen = createElement(HomeScreen);
  return { server, ...(await openScreen(screen, { token: 'token-1', server, storage })) };
}

test('a caregiver with no baby is asked to add one, and then sees home', async () => {
  const { text, type, press, server } = await openHome(smallServer({ babies: [] }));
  assert.ok(text().includes('Who are you feeding?'));

  await press('Add baby');
  assert.ok(text().includes('Enter a name'));
  assert.deepEqual(server.writes(), []);

  await type('Name', ' Testling ');
  await type('Date of birth (optional)', '2026-01-01');
  await press('Add baby');
  const [saved] = server.writes();
  assert.match(saved?.url ?? '', /\/api\/babies\/[0-9a-f-]{36}$/);
  assert.deepEqual(saved?.body, {
    name: 'Testling',
    date_of_birth: '2026-01-01',
    updated_at_ms: OPENED_AT_MS,
  });
  assert.ok(text().includes('No feeding in the last 7 days'));
});

test('home says how long ago the last feeding was and which side, and what today adds up to', async () => {
  const feedings = [
    bottleFeeding({ occurred_at_ms: OPENED_AT_MS - 5 * HOUR_MS }),
    breastFeeding({ occurred_at_ms: OPENED_AT_MS - 130 * MINUTE_MS, duration_secs: 720 }),
  ];
  const { text, passTime, server } = await openHome(smallServer({ feedings }));
  assert.ok(text().includes('2 h 10 min ago'));
  assert.ok(text().includes('Left side, 12 min'));
  // The bottle was before midnight.
  assert.ok(text().includes('1 feeding today'));

  server.failure = offline;
  await passTime(MINUTE_MS);
  assert.ok(text().includes('2 h 11 min ago'), 'the last answer stays when a refresh fails');
  assert.ok(text().includes('cannot be reached'));
  server.failure = undefined;
  await passTime(MINUTE_MS);
  assert.ok(!text().includes('cannot be reached'));
});

test('a breast timer is started, switched to the other side and stopped', async () => {
  const { text, press, passTime, server } = await openHome();
  await press('Left');
  const started = {
    baby_id: BABY.id,
    side: 'left',
    started_at_ms: OPENED_AT_MS,
    utc_offset_mins: 0,
    updated_at_ms: OPENED_AT_MS,
  };
  assert.deepEqual(server.writes()[0]?.body, started);
  assert.ok(text().includes('Feeding on the left side'));

  await passTime(5 * MINUTE_MS);
  assert.ok(text().includes('5:00'));
  await press('Switch to right');
  const switched = { ...started, side: 'right', updated_at_ms: OPENED_AT_MS + 5 * MINUTE_MS };
  assert.deepEqual(server.writes()[1]?.body, switched);
  assert.equal(server.writes()[1]?.url, server.writes()[0]?.url);
  assert.ok(text().includes('Feeding on the right side'));

  await passTime(5 * MINUTE_MS);
  await press('Stop');
  assert.equal(server.writes()[2]?.url, `${server.writes()[0]?.url}/stop`);
  assert.deepEqual(server.writes()[2]?.body, { stopped_at_ms: OPENED_AT_MS + 10 * MINUTE_MS });
  assert.ok(text().includes('10 min ago'));
  assert.ok(text().includes('Both sides, 10 min'));
});

test('a timer that could not be started is tried again with the time it was pressed', async () => {
  const { text, press, passTime, server } = await openHome();
  server.failure = offline;
  await press('Right');
  assert.ok(text().includes('cannot be reached'));

  await passTime(2 * MINUTE_MS);
  server.failure = undefined;
  await press('Send the start again');
  const [first, second] = server.writes();
  assert.equal(second?.url, first?.url);
  assert.deepEqual(second?.body, first?.body);
  assert.ok(text().includes('2:00'));
});

test('a stop that could not be sent is tried again with the time it was pressed', async () => {
  const { text, press, passTime, server } = await openHome(
    smallServer({ breast_timers: [breastTimer({})] }),
  );
  await passTime(5 * MINUTE_MS);
  server.failure = offline;
  await press('Stop');
  assert.ok(text().includes('cannot be reached'));

  await passTime(20 * MINUTE_MS);
  assert.ok(text().includes('5:00'));
  server.failure = undefined;
  await press('Send the stop again');
  assert.deepEqual(server.writes()[1]?.body, { stopped_at_ms: OPENED_AT_MS + 5 * MINUTE_MS });
  assert.ok(text().includes('Left side, 5 min'));
});

test('a timer left running for more than a day can only be given its end', async () => {
  const started_at_ms = OPENED_AT_MS - 25 * HOUR_MS;
  const { text, type, press, server } = await openHome(
    smallServer({ breast_timers: [breastTimer({ started_at_ms })] }),
  );
  assert.ok(!text().includes('Stop'));
  assert.ok(text().includes('When did it end?'));

  // It starts out at the start, which cannot be the end.
  await press('Save the end');
  assert.ok(text().includes('after it started'));
  assert.deepEqual(server.writes(), []);

  await type('Time it ended', '2:30 am');
  await press('Save the end');
  assert.deepEqual(server.writes()[0]?.body, {
    stopped_at_ms: Date.parse('2026-01-01T02:30:00Z'),
  });
});

test('a forgotten timer can be given an earlier end, and the server’s words are shown', async () => {
  const started_at_ms = OPENED_AT_MS - 2 * HOUR_MS;
  const { text, type, press, server } = await openHome(
    smallServer({ breast_timers: [breastTimer({ started_at_ms })] }),
  );
  await press('It ended earlier');
  await type('Time it ended', '4:00 am');
  await press('Save the end');
  assert.ok(text().includes('has not come yet'));

  server.failure = () => refusal(400, 'Choose an earlier end.');
  await type('Time it ended', '1:25 am');
  await press('Save the end');
  assert.ok(text().includes('Choose an earlier end.'));
  server.failure = undefined;
  await press('Save the end');
  assert.deepEqual(server.writes()[1]?.body, {
    stopped_at_ms: Date.parse('2026-01-02T01:25:00Z'),
  });
});

test('a timer another caregiver starts shows within half a minute', async () => {
  const { text, passTime, server } = await openHome();
  server.kept.breast_timers = [breastTimer({ side: 'right' })];
  await passTime(30_000);
  assert.ok(text().includes('Feeding on the right side'));
});

test('switching baby shows the other’s feedings, and is remembered', async () => {
  const storage = memoryStorage();
  const server = smallServer({
    babies: [BABY, OTHER_BABY],
    feedings: [bottleFeeding({ baby_id: OTHER_BABY.id })],
  });
  const { text, press } = await openHome(server, storage);
  assert.ok(text().includes('No feeding in the last 7 days'));
  await press('Mockling');
  assert.ok(text().includes('4 oz of formula'));

  const reopened = await openHome(server, storage);
  assert.ok(reopened.text().includes('4 oz of formula'));
});

test('a server that cannot be reached is said, and asked again on a press', async () => {
  const server = smallServer();
  server.failure = offline;
  const { text, press } = await openHome(server);
  assert.ok(text().includes('cannot be reached'));
  server.failure = undefined;
  await press('Try again');
  assert.ok(text().includes('No feeding in the last 7 days'));
});

test('the bottle button opens the form', async () => {
  const { press, visited } = await openHome();
  await press('Bottle');
  assert.deepEqual(visited, ['push /log-bottle']);
});
