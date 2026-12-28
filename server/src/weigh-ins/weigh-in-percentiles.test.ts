import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test, type TestContext } from 'node:test';

import {
  weighInChangesSchema,
  weighInListSchema,
  weighInSchema,
  type BabyWrite,
} from '@didsheeat/shared';

import { addCaregiver } from '../testing/caregivers.ts';
import { addBaby, TEST_BABY, TEST_NOW_MS, weighIn } from '../testing/entries.ts';
import { startTestServer } from '../testing/test-server.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

async function serverWithWeighIn(t: TestContext, changed: Partial<BabyWrite> = {}) {
  const server = await startTestServer();
  t.after(server.stop);
  const ada = addCaregiver(server, 'ada@example.test');
  const baby_id = await addBaby(ada);
  const changeBaby = (parts: Partial<BabyWrite>, updated_at_ms: number) =>
    ada.api('PUT', `/babies/${baby_id}`, { ...TEST_BABY, ...parts, updated_at_ms });
  await changeBaby(changed, TEST_NOW_MS + 1);
  const path = `/weigh-ins/${randomUUID()}`;
  const weighAt = async (
    occurred_at_ms: number,
    utc_offset_mins: number,
    updated_at_ms: number,
  ) => {
    const write = { ...weighIn(baby_id, updated_at_ms), occurred_at_ms, utc_offset_mins };
    const response = await ada.api('PUT', path, { ...write, weight_grams: 3232 });
    return weighInSchema.parse(await response.json()).weight_percentile;
  };
  const listed = async () => {
    const range = `baby_id=${baby_id}&from_ms=0&until_ms=${TEST_NOW_MS * 2}`;
    const response = await ada.api('GET', `/weigh-ins?${range}`);
    return weighInListSchema.parse(await response.json()).weigh_ins[0]?.weight_percentile;
  };
  return { ada, changeBaby, weighAt, listed };
}

test('the same percentile is in the answer to a save, the list and a catch-up read', async (t) => {
  const { ada, weighAt, listed } = await serverWithWeighIn(t);
  assert.equal(await weighAt(TEST_NOW_MS, -300, TEST_NOW_MS), 50);
  assert.equal(await listed(), 50);
  const changes = await ada.api('GET', '/weigh-ins/changes?since=0');
  const [weigh_in] = weighInChangesSchema.parse(await changes.json()).weigh_ins;
  assert.ok(weigh_in && !weigh_in.is_deleted);
  assert.equal(weigh_in.weight_percentile, 50);
});

test('a baby’s age is counted by the day it was where the weigh-in was made', async (t) => {
  // 03:04 on 2 January in UTC is still the day of birth in New York.
  const { weighAt } = await serverWithWeighIn(t);
  const on_day_of_birth = await weighAt(TEST_NOW_MS, -300, TEST_NOW_MS);
  const a_day_old = await weighAt(TEST_NOW_MS, 0, TEST_NOW_MS + 1);
  assert.equal(on_day_of_birth, 50);
  assert.notEqual(a_day_old, on_day_of_birth);
});

test('there is no percentile without a date of birth or a sex, or before birth', async (t) => {
  for (const missing of [{ date_of_birth: null }, { sex: null }, { date_of_birth: '2026-01-03' }]) {
    const { weighAt, listed } = await serverWithWeighIn(t, missing);
    assert.equal(await weighAt(TEST_NOW_MS, -300, TEST_NOW_MS), null);
    assert.equal(await listed(), null);
  }
});

test('a percentile follows a change of the baby', async (t) => {
  const { changeBaby, weighAt, listed } = await serverWithWeighIn(t, { sex: null });
  await weighAt(TEST_NOW_MS, -300, TEST_NOW_MS);
  assert.equal(await listed(), null);
  await changeBaby({ sex: 'female' }, TEST_NOW_MS + 2);
  assert.equal(await listed(), 50);
  await changeBaby({ sex: 'male' }, TEST_NOW_MS + 3);
  assert.ok(Number(await listed()) < 45);
});

test('a baby born early is compared by its corrected age, and not before its due date', async (t) => {
  const early = { date_of_birth: '2025-11-20', due_date: '2026-01-01' };
  const { ada, changeBaby, weighAt, listed } = await serverWithWeighIn(t, early);
  assert.equal(await weighAt(TEST_NOW_MS, -300, TEST_NOW_MS), 50);
  const changes = await ada.api('GET', '/weigh-ins/changes?since=0');
  const [weigh_in] = weighInChangesSchema.parse(await changes.json()).weigh_ins;
  assert.ok(weigh_in && !weigh_in.is_deleted && weigh_in.is_age_corrected);
  assert.equal(await weighAt(TEST_NOW_MS - DAY_MS, -300, TEST_NOW_MS + 1), null);
  await changeBaby({ ...early, due_date: null }, TEST_NOW_MS + 2);
  assert.ok(Number(await listed()) < 5, 'by the age since birth');
});

test('from 24 months after the due date a baby born early is compared by its age', async (t) => {
  const early = { date_of_birth: '2023-11-20', due_date: '2024-01-01' };
  const { ada, weighAt } = await serverWithWeighIn(t, early);
  const isAgeCorrected = async () => {
    const changes = await ada.api('GET', '/weigh-ins/changes?since=0');
    const [weigh_in] = weighInChangesSchema.parse(await changes.json()).weigh_ins;
    return weigh_in && !weigh_in.is_deleted && weigh_in.is_age_corrected;
  };
  // 730 days after the due date, then 731.
  assert.notEqual(await weighAt(TEST_NOW_MS - DAY_MS, -300, TEST_NOW_MS), null);
  assert.equal(await isAgeCorrected(), true);
  assert.notEqual(await weighAt(TEST_NOW_MS, -300, TEST_NOW_MS + 1), null);
  assert.equal(await isAgeCorrected(), false);
});
