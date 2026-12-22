import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test, type TestContext } from 'node:test';

import { diaperChangesSchema, diaperListSchema, diaperSchema } from '@didsheeat/shared';

import { addCaregiver, type TestCaregiver } from '../testing/caregivers.ts';
import { addBaby, TEST_NOW_MS, wetDiaper } from '../testing/entries.ts';
import { startTestServer } from '../testing/test-server.ts';

// Ids are made on devices, so two households can hold the same ones. Each sees only its own rows.

const BABY_ID = randomUUID();
const DIAPER_ID = randomUUID();
const PATH = `/diapers/${DIAPER_ID}`;

const ADA_DIAPER = { ...wetDiaper(BABY_ID), note: 'from Ada' };
const EVE_DIAPER = { ...wetDiaper(BABY_ID), note: 'from Eve' };

async function householdsWithSameIds(t: TestContext) {
  const server = await startTestServer();
  t.after(server.stop);
  const ada = addCaregiver(server, 'ada@example.test');
  const eve = addCaregiver(server, 'eve@example.test');
  for (const [caregiver, diaper] of [[ada, ADA_DIAPER] as const, [eve, EVE_DIAPER] as const]) {
    await addBaby(caregiver, BABY_ID);
    await caregiver.api('PUT', PATH, diaper);
  }
  return { ada, eve };
}

async function listNotes(caregiver: TestCaregiver) {
  const query = `baby_id=${BABY_ID}&from_ms=0&until_ms=${TEST_NOW_MS * 2}`;
  const response = await caregiver.api('GET', `/diapers?${query}`);
  return diaperListSchema.parse(await response.json()).diapers.map(({ note }) => note);
}

async function readChanges(caregiver: TestCaregiver) {
  const response = await caregiver.api('GET', '/diapers/changes?since=0');
  return diaperChangesSchema.parse(await response.json());
}

test('a list of diapers holds one household, though another has a baby of that id', async (t) => {
  const { ada, eve } = await householdsWithSameIds(t);
  assert.deepEqual(await listNotes(ada), ['from Ada']);
  assert.deepEqual(await listNotes(eve), ['from Eve']);
});

test('a catch-up read of diapers holds one household, whose changes are counted alone', async (t) => {
  const { ada, eve } = await householdsWithSameIds(t);
  for (const caregiver of [ada, eve]) {
    const { diapers, next_since } = await readChanges(caregiver);
    assert.equal(diapers.length, 1);
    assert.equal(next_since, 1);
  }
});

test('sending a diaper answers with the diaper of that household', async (t) => {
  const { ada, eve } = await householdsWithSameIds(t);
  for (const [caregiver, sent] of [[ada, ADA_DIAPER] as const, [eve, EVE_DIAPER] as const]) {
    const response = await caregiver.api('PUT', PATH, sent);
    assert.equal(diaperSchema.parse(await response.json()).note, sent.note);
  }
});

test('deleting a diaper leaves the diaper of the other household', async (t) => {
  const { ada, eve } = await householdsWithSameIds(t);
  await eve.api('DELETE', `${PATH}?updated_at_ms=${TEST_NOW_MS + 1}`);
  assert.deepEqual(await listNotes(eve), []);
  assert.deepEqual(await listNotes(ada), ['from Ada']);
});
