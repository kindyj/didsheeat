import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test, type TestContext } from 'node:test';

import { addCaregiver, type TestCaregiver } from '../testing/caregivers.ts';
import {
  addBaby,
  bottleFeeding,
  breastFeeding,
  breastTimer,
  feedingSchedule,
  partlyFrozenPumping,
  pumpingTimer,
  TEST_BABY,
  TEST_NOW_MS,
  weighIn,
  wetDiaper,
} from '../testing/entries.ts';
import { startTestServer, type TestServer } from '../testing/test-server.ts';

const LATER_MS = TEST_NOW_MS + 1000;

/** Each kind of entry about a baby: its table, the path of its routes and one of them. */
const KINDS = [
  { table: 'feedings', path: 'feedings', write: breastFeeding },
  { table: 'feedings', path: 'feedings', write: bottleFeeding },
  { table: 'diapers', path: 'diapers', write: wetDiaper },
  { table: 'weigh_ins', path: 'weigh-ins', write: weighIn },
];

async function put(caregiver: TestCaregiver, path: string, body: unknown) {
  const response = await caregiver.api('PUT', path, body);
  assert.equal(response.status, 200);
}

/** Records one entry of each kind, a running timer and a feeding schedule for a baby. */
async function recordAll(caregiver: TestCaregiver, baby_id: string) {
  const ids = KINDS.map(() => randomUUID());
  for (const [index, { path, write }] of KINDS.entries()) {
    await put(caregiver, `/${path}/${ids[index]}`, write(baby_id));
  }
  await put(caregiver, `/breast-timers/${randomUUID()}`, breastTimer(baby_id));
  await put(caregiver, `/feeding-schedules/${baby_id}`, feedingSchedule());
  return ids;
}

/** Twins, each with everything recorded for them, and a pumping, which is about no baby. */
async function householdWithTwins(t: TestContext) {
  const server = await startTestServer();
  t.after(server.stop);
  const ada = addCaregiver(server, 'ada@example.test');
  const bob = addCaregiver(server, 'bob@example.test', ada.household_id);
  const [baby_id, twin_id] = [await addBaby(ada), await addBaby(ada)];
  const entry_ids = await recordAll(bob, baby_id);
  await recordAll(bob, twin_id);
  await put(bob, `/pumpings/${randomUUID()}`, partlyFrozenPumping());
  await put(bob, `/pumping-timers/${randomUUID()}`, pumpingTimer());
  const deleteAt = (updated_at_ms: number, caregiver = ada) =>
    caregiver.api('DELETE', `/babies/${baby_id}?updated_at_ms=${updated_at_ms}`);
  return { server, ada, bob, baby_id, twin_id, entry_ids, deleteAt };
}

function everyRow({ database }: TestServer) {
  const tables = database.all("SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name");
  return tables.map(({ name }) => [name, database.all(`SELECT * FROM ${String(name)}`)]);
}

/** Every table that says which baby a row is about, whatever is added later. */
function tablesAboutBabies({ database }: TestServer) {
  return database
    .all(
      `SELECT name FROM sqlite_schema AS tables WHERE type = 'table' AND EXISTS (
         SELECT 1 FROM pragma_table_info(tables.name) AS columns WHERE columns.name = 'baby_id')`,
    )
    .map(({ name }) => String(name));
}

/** What a marker may hold. Any other column, now or later, must be null. */
const MARKER_COLUMNS = [
  'id',
  'household_id',
  'baby_id',
  'updated_at_ms',
  'is_deleted',
  'change_number',
];

function assertIsMarker(row: Record<string, unknown> | undefined, where: string) {
  assert.ok(row, where);
  assert.equal(row.is_deleted, 1, where);
  for (const [column, stored] of Object.entries(row)) {
    assert.equal(stored === null, !MARKER_COLUMNS.includes(column), `${where}.${column}`);
  }
}

test('deleting a baby leaves none of what was recorded of it, in any table', async (t) => {
  const { server, baby_id, deleteAt } = await householdWithTwins(t);
  const tables = tablesAboutBabies(server);
  assert.deepEqual(tables.toSorted(), [
    ...['breast_timers', 'diapers', 'feeding_schedules', 'feedings', 'weigh_ins'],
  ]);

  const response = await deleteAt(LATER_MS);

  assert.equal(response.status, 200);
  const marker = { id: baby_id, is_deleted: true, updated_at_ms: LATER_MS };
  assert.deepEqual(await response.json(), marker);
  assertIsMarker(server.database.get('SELECT * FROM babies WHERE id = ?', baby_id), 'babies');
  for (const table of tables) {
    const rows = server.database.all(`SELECT * FROM ${table} WHERE baby_id = ?`, baby_id);
    const expected_count = KINDS.filter((kind) => kind.table === table).length;
    assert.equal(rows.length, expected_count, table);
    for (const row of rows) assertIsMarker(row, table);
  }
});

test('deleting a baby touches neither its twin nor what is about no baby', async (t) => {
  const { server, twin_id, deleteAt } = await householdWithTwins(t);
  const everythingElse = () => [
    server.database.all('SELECT * FROM babies WHERE id = ?', twin_id),
    ...tablesAboutBabies(server).map((table) =>
      server.database.all(`SELECT * FROM ${table} WHERE baby_id = ?`, twin_id),
    ),
    server.database.all('SELECT * FROM pumpings'),
    server.database.all('SELECT * FROM pumping_timers'),
  ];
  const before = everythingElse();
  await deleteAt(LATER_MS);
  assert.deepEqual(everythingElse(), before);
});

test('a household that has a baby of the same id keeps its own', async (t) => {
  const { server, baby_id, entry_ids, deleteAt } = await householdWithTwins(t);
  const eve = addCaregiver(server, 'eve@example.test');
  await addBaby(eve, baby_id);
  for (const [index, { path, write }] of KINDS.entries()) {
    await put(eve, `/${path}/${entry_ids[index]}`, write(baby_id));
  }
  await put(eve, `/breast-timers/${randomUUID()}`, breastTimer(baby_id));
  await put(eve, `/feeding-schedules/${baby_id}`, feedingSchedule());
  const rowsOfEve = () =>
    ['babies', ...tablesAboutBabies(server)].map((table) =>
      server.database.all(`SELECT * FROM ${table} WHERE household_id = ?`, eve.household_id),
    );
  const before = rowsOfEve();
  await deleteAt(LATER_MS);
  assert.deepEqual(rowsOfEve(), before);
});

test('deleting a baby again changes nothing more, and gives the same answer', async (t) => {
  const { server, baby_id, deleteAt } = await householdWithTwins(t);
  const first = await (await deleteAt(LATER_MS)).json();
  assert.deepEqual(first, { id: baby_id, is_deleted: true, updated_at_ms: LATER_MS });
  const after_first = everyRow(server);
  for (const updated_at_ms of [LATER_MS, LATER_MS + 1]) {
    const again = await deleteAt(updated_at_ms);
    assert.equal(again.status, 200);
    assert.deepEqual(await again.json(), first);
  }
  assert.deepEqual(everyRow(server), after_first);
});

test('only the owner deletes a baby', async (t) => {
  const { server, bob, deleteAt } = await householdWithTwins(t);
  const before = everyRow(server);
  const refused = await deleteAt(LATER_MS, bob);
  assert.equal(refused.status, 403);
  const unknown = await bob.api('DELETE', `/babies/${randomUUID()}?updated_at_ms=${LATER_MS}`);
  assert.equal(unknown.status, 403);
  assert.deepEqual(everyRow(server), before);
});

test('no later change brings back a deleted baby or anything recorded for it', async (t) => {
  const { server, ada, bob, baby_id, entry_ids, deleteAt } = await householdWithTwins(t);
  await deleteAt(LATER_MS);
  const after_deletion = everyRow(server);
  const much_later_ms = LATER_MS + 9000;

  const renamed = { ...TEST_BABY, name: 'Renamed Baby', updated_at_ms: much_later_ms };
  const rename = await ada.api('PUT', `/babies/${baby_id}`, renamed);
  assert.equal(rename.status, 200);
  assert.deepEqual(await rename.json(), {
    id: baby_id,
    is_deleted: true,
    updated_at_ms: LATER_MS,
  });

  for (const [index, { path, write }] of KINDS.entries()) {
    const edit = write(baby_id, much_later_ms);
    // An entry that was there answers with its marker, as any deleted entry does.
    const edited = await bob.api('PUT', `/${path}/${entry_ids[index]}`, edit);
    assert.equal(edited.status, 200, path);
    assert.match(await edited.text(), /"is_deleted":true/);
    assert.equal((await bob.api('PUT', `/${path}/${randomUUID()}`, edit)).status, 404, path);
    const range = `baby_id=${baby_id}&from_ms=0&until_ms=9000000000000`;
    assert.equal((await bob.api('GET', `/${path}?${range}`)).status, 404, path);
  }
  const timer = await bob.api('PUT', `/breast-timers/${randomUUID()}`, breastTimer(baby_id));
  assert.equal(timer.status, 404);
  const schedule = feedingSchedule(much_later_ms);
  const late_schedule = await bob.api('PUT', `/feeding-schedules/${baby_id}`, schedule);
  assert.equal(late_schedule.status, 404);
  assert.deepEqual(everyRow(server), after_deletion);
});

test('a timer that ran for a deleted baby cannot be stopped into a feeding', async (t) => {
  const { server, bob, baby_id, deleteAt } = await householdWithTwins(t);
  const timer = server.database.get('SELECT id FROM breast_timers WHERE baby_id = ?', baby_id);
  await deleteAt(LATER_MS);
  const after_deletion = everyRow(server);
  const stop = { stopped_at_ms: LATER_MS + 1000 };
  const stopped = await bob.api('PUT', `/breast-timers/${String(timer?.id)}/stop`, stop);
  assert.equal(stopped.status, 404);
  assert.deepEqual(everyRow(server), after_deletion);
});

test('a deletion older than the last change to the baby changes nothing', async (t) => {
  const { server, deleteAt } = await householdWithTwins(t);
  const before = everyRow(server);
  const response = await deleteAt(TEST_NOW_MS - 1);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /"is_deleted":false/);
  assert.deepEqual(everyRow(server), before);
});

test('an entry changed after the baby was deleted is erased too, and keeps its later time', async (t) => {
  const { server, bob, baby_id, entry_ids, deleteAt } = await householdWithTwins(t);
  const [feeding_id = ''] = entry_ids;
  await put(bob, `/feedings/${feeding_id}`, breastFeeding(baby_id, LATER_MS + 5));
  await deleteAt(LATER_MS);
  const marker = server.database.get('SELECT * FROM feedings WHERE id = ?', feeding_id);
  assertIsMarker(marker, 'feedings');
  assert.equal(marker?.updated_at_ms, LATER_MS + 5);
});

test('a deletion is refused without its time, from the far future, or of nothing', async (t) => {
  const { server, ada, baby_id, deleteAt } = await householdWithTwins(t);
  const before = everyRow(server);
  assert.equal((await ada.api('DELETE', `/babies/${baby_id}`)).status, 400);
  assert.equal((await deleteAt(TEST_NOW_MS * 2)).status, 400);
  const unknown = await ada.api('DELETE', `/babies/${randomUUID()}?updated_at_ms=${LATER_MS}`);
  assert.equal(unknown.status, 404);
  assert.deepEqual(everyRow(server), before);
});

test('deleting a baby goes by the entries and numbers of its own household only', async (t) => {
  const { server, ada, baby_id, twin_id, deleteAt } = await householdWithTwins(t);
  const eve = addCaregiver(server, 'eve@example.test');
  for (const id of [baby_id, randomUUID(), randomUUID(), randomUUID()]) await addBaby(eve, id);
  const rowsOf = (table: string, about_id: string) =>
    server.database.all(
      `SELECT * FROM ${table} WHERE household_id = ? AND baby_id = ? ORDER BY change_number`,
      ...[ada.household_id, about_id],
    );
  const highestOf = (table: string) =>
    server.database.get(
      `SELECT MAX(change_number) AS highest FROM ${table} WHERE household_id = ?`,
      ada.household_id,
    )?.highest;
  const before = KINDS.map(({ table }) => ({
    table,
    twins: rowsOf(table, twin_id),
    erased_count: rowsOf(table, baby_id).length,
    highest: Number(highestOf(table)),
  }));
  const highest_baby = Number(highestOf('babies'));
  // Eve's entries have the ids of the twin's, are about the baby's id, and are more.
  for (const [index, { path, write }] of KINDS.entries()) {
    for (const { id } of before[index]?.twins ?? []) {
      await put(eve, `/${path}/${String(id)}`, write(baby_id));
    }
    for (let more = 0; more < 5; more += 1) {
      await put(eve, `/${path}/${randomUUID()}`, write(baby_id));
    }
  }

  assert.equal((await deleteAt(LATER_MS)).status, 200);

  for (const { table, twins, erased_count, highest } of before) {
    assert.deepEqual(rowsOf(table, twin_id), twins, table);
    assert.equal(highestOf(table), highest + erased_count, table);
  }
  assert.equal(highestOf('babies'), highest_baby + 1);
});
