import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test, type TestContext } from 'node:test';

import { weighInChangesSchema, weighInListSchema, weighInSchema } from '@didsheeat/shared';

import { addCaregiver, type TestCaregiver } from '../testing/caregivers.ts';
import { addBaby, TEST_NOW_MS, weighIn } from '../testing/entries.ts';
import { startTestServer } from '../testing/test-server.ts';

// Ids are made on devices, so two households can hold the same ones. Each sees only its own rows.

const BABY_ID = randomUUID();
const WEIGH_IN_ID = randomUUID();
const PATH = `/weigh-ins/${WEIGH_IN_ID}`;

const ADA_WEIGH_IN = { ...weighIn(BABY_ID), note: 'from Ada' };
const EVE_WEIGH_IN = { ...weighIn(BABY_ID), note: 'from Eve' };

async function householdsWithSameIds(t: TestContext) {
  const server = await startTestServer();
  t.after(server.stop);
  const ada = addCaregiver(server, 'ada@example.test');
  const eve = addCaregiver(server, 'eve@example.test');
  for (const [caregiver, weigh_in] of [
    [ada, ADA_WEIGH_IN] as const,
    [eve, EVE_WEIGH_IN] as const,
  ]) {
    await addBaby(caregiver, BABY_ID);
    await caregiver.api('PUT', PATH, weigh_in);
  }
  return { ada, eve };
}

async function listNotes(caregiver: TestCaregiver) {
  const query = `baby_id=${BABY_ID}&from_ms=0&until_ms=${TEST_NOW_MS * 2}`;
  const response = await caregiver.api('GET', `/weigh-ins?${query}`);
  return weighInListSchema.parse(await response.json()).weigh_ins.map(({ note }) => note);
}

async function readChanges(caregiver: TestCaregiver) {
  const response = await caregiver.api('GET', '/weigh-ins/changes?since=0');
  return weighInChangesSchema.parse(await response.json());
}

test('a list of weigh-ins holds one household, though another has a baby of that id', async (t) => {
  const { ada, eve } = await householdsWithSameIds(t);
  assert.deepEqual(await listNotes(ada), ['from Ada']);
  assert.deepEqual(await listNotes(eve), ['from Eve']);
});

test('a catch-up read of weigh-ins holds one household, whose changes are counted alone', async (t) => {
  const { ada, eve } = await householdsWithSameIds(t);
  for (const caregiver of [ada, eve]) {
    const { weigh_ins, next_since } = await readChanges(caregiver);
    assert.equal(weigh_ins.length, 1);
    assert.equal(next_since, 1);
  }
});

test('sending a weigh-in answers with the weigh-in of that household', async (t) => {
  const { ada, eve } = await householdsWithSameIds(t);
  for (const [caregiver, sent] of [[ada, ADA_WEIGH_IN] as const, [eve, EVE_WEIGH_IN] as const]) {
    const response = await caregiver.api('PUT', PATH, sent);
    assert.equal(weighInSchema.parse(await response.json()).note, sent.note);
  }
});

test('deleting a weigh-in leaves the weigh-in of the other household', async (t) => {
  const { ada, eve } = await householdsWithSameIds(t);
  await eve.api('DELETE', `${PATH}?updated_at_ms=${TEST_NOW_MS + 1}`);
  assert.deepEqual(await listNotes(eve), []);
  assert.deepEqual(await listNotes(ada), ['from Ada']);
});
