import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test, type TestContext } from 'node:test';

import { feedingScheduleListSchema, feedingScheduleSchema, WEEKDAYS } from '@didsheeat/shared';

import { addCaregiver, type TestCaregiver } from '../testing/caregivers.ts';
import { addBaby, feedingSchedule, TEST_NOW_MS } from '../testing/entries.ts';
import { startTestServer } from '../testing/test-server.ts';

const LATER_MS = TEST_NOW_MS + 1000;

async function serverWithSchedule(t: TestContext) {
  const server = await startTestServer();
  t.after(server.stop);
  const ada = addCaregiver(server, 'ada@example.test');
  const bob = addCaregiver(server, 'bob@example.test', ada.household_id);
  const baby_id = await addBaby(ada);
  const path = `/feeding-schedules/${baby_id}`;
  assert.equal((await ada.api('PUT', path, feedingSchedule())).status, 200);
  return { server, ada, bob, baby_id, path };
}

async function listSchedules(caregiver: TestCaregiver) {
  const response = await caregiver.api('GET', '/feeding-schedules');
  assert.equal(response.status, 200);
  return feedingScheduleListSchema.parse(await response.json()).feeding_schedules;
}

test('every caregiver sees the schedule, and sending it twice leaves one', async (t) => {
  const { ada, bob, baby_id, path } = await serverWithSchedule(t);
  const again = await ada.api('PUT', path, feedingSchedule());
  const expected = { ...feedingSchedule(), baby_id };
  assert.deepEqual(await again.json(), expected);
  assert.deepEqual(await listSchedules(bob), [expected]);
});

test('any caregiver changes every part of it, and the answer is what is kept', async (t) => {
  const { ada, bob, baby_id, path } = await serverWithSchedule(t);
  const changed = {
    volume_ml: 120,
    step_volume_ml: 5,
    step_weekdays: [...WEEKDAYS],
    maximum_volume_ml: null,
    is_paused: true,
    feedings_per_day: 10,
    set_at_ms: LATER_MS,
    utc_offset_mins: 60,
    updated_at_ms: LATER_MS,
  };
  const response = await bob.api('PUT', path, changed);
  assert.deepEqual(await response.json(), { ...changed, baby_id });
  assert.deepEqual(await listSchedules(ada), [{ ...changed, baby_id }]);
});

test('an older change, or another of the same millisecond, changes nothing', async (t) => {
  const { ada, bob, baby_id, path } = await serverWithSchedule(t);
  for (const updated_at_ms of [TEST_NOW_MS - 1, TEST_NOW_MS]) {
    const response = await bob.api('PUT', path, {
      ...feedingSchedule(updated_at_ms),
      volume_ml: 60,
    });
    assert.equal(response.status, 200);
    const kept = feedingScheduleSchema.parse(await response.json());
    assert.deepEqual(kept, { ...feedingSchedule(), baby_id });
  }
  assert.equal((await listSchedules(ada))[0]?.volume_ml, 100);
});

test('each baby has its own, in the order the babies were added', async (t) => {
  const { server, ada, baby_id, path } = await serverWithSchedule(t);
  server.clock.advance(1000);
  const twin_id = await addBaby(ada);
  const twins = { ...feedingSchedule(LATER_MS), volume_ml: 60 };
  const twins_answer = await ada.api('PUT', `/feeding-schedules/${twin_id}`, twins);
  assert.deepEqual(await twins_answer.json(), { ...twins, baby_id: twin_id });
  const answer = await ada.api('PUT', path, feedingSchedule());
  assert.deepEqual(await answer.json(), { ...feedingSchedule(), baby_id });
  assert.deepEqual(
    (await listSchedules(ada)).map((schedule) => [schedule.baby_id, schedule.volume_ml]),
    [
      [baby_id, 100],
      [twin_id, 60],
    ],
  );
});

test('two households with a baby of the same id each have their own', async (t) => {
  const { server, ada, baby_id, path } = await serverWithSchedule(t);
  const eve = addCaregiver(server, 'eve@example.test');
  await addBaby(eve, baby_id);
  assert.deepEqual(await listSchedules(eve), []);
  const eves = { ...feedingSchedule(LATER_MS), volume_ml: 60 };
  const response = await eve.api('PUT', path, eves);
  assert.deepEqual(await response.json(), { ...eves, baby_id });
  assert.deepEqual(await listSchedules(eve), [{ ...eves, baby_id }]);
  assert.deepEqual(await listSchedules(ada), [{ ...feedingSchedule(), baby_id }]);
});

test('a schedule is refused for an unknown baby, from the far future, or out of bounds', async (t) => {
  const { server, ada, path } = await serverWithSchedule(t);
  const before = server.database.all('SELECT * FROM feeding_schedules');
  const unknown = await ada.api('PUT', `/feeding-schedules/${randomUUID()}`, feedingSchedule());
  assert.equal(unknown.status, 404);
  const next = feedingSchedule(LATER_MS);
  for (const wrong of [
    { updated_at_ms: TEST_NOW_MS * 2 },
    { set_at_ms: TEST_NOW_MS * 2 },
    { volume_ml: 2001, maximum_volume_ml: null },
    { maximum_volume_ml: 99 },
    { step_volume_ml: 0 },
    { step_weekdays: [] },
  ]) {
    const response = await ada.api('PUT', path, { ...next, ...wrong });
    assert.equal(response.status, 400, JSON.stringify(wrong));
  }
  assert.deepEqual(server.database.all('SELECT * FROM feeding_schedules'), before);
});

test('it stays when the caregiver who set it deletes their account', async (t) => {
  const { ada, bob, baby_id, path } = await serverWithSchedule(t);
  const bobs = feedingSchedule(LATER_MS);
  await bob.api('PUT', path, bobs);
  assert.equal((await bob.api('DELETE', '/account')).status, 204);
  assert.deepEqual(await listSchedules(ada), [{ ...bobs, baby_id }]);
});
