import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test, type TestContext } from 'node:test';

import { addCaregiver } from '../testing/caregivers.ts';
import { addBaby, TEST_NOW_MS, weighIn } from '../testing/entries.ts';
import { startTestServer } from '../testing/test-server.ts';

async function serverWithWeighIn(t: TestContext) {
  const server = await startTestServer();
  t.after(server.stop);
  const ada = addCaregiver(server, 'ada@example.test');
  const baby_id = await addBaby(ada);
  const id = randomUUID();
  await ada.api('PUT', `/weigh-ins/${id}`, weighIn(baby_id));
  return {
    ada,
    baby_id,
    id,
    deleteAt: (updated_at_ms: number) =>
      ada.api('DELETE', `/weigh-ins/${id}?updated_at_ms=${updated_at_ms}`),
    storedRow: () => server.database.get('SELECT * FROM weigh_ins WHERE id = ?', id),
  };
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

test('deleting a weigh-in leaves none of its contents in the row', async (t) => {
  const { baby_id, id, deleteAt, storedRow } = await serverWithWeighIn(t);

  const response = await deleteAt(TEST_NOW_MS + 1);

  assert.equal(response.status, 200);
  const marker = { id, baby_id, updated_at_ms: TEST_NOW_MS + 1, is_deleted: true };
  assert.deepEqual(await response.json(), marker);
  const row = storedRow();
  assert.ok(row);
  assert.equal(row.is_deleted, 1);
  for (const [column, stored] of Object.entries(row)) {
    assert.equal(stored === null, !MARKER_COLUMNS.includes(column), column);
  }
});

test('a deleted weigh-in stays deleted, even when a newer edit arrives', async (t) => {
  const { ada, baby_id, id, deleteAt, storedRow } = await serverWithWeighIn(t);
  await deleteAt(TEST_NOW_MS + 1);
  const marker = storedRow();

  const edit = await ada.api('PUT', `/weigh-ins/${id}`, weighIn(baby_id, TEST_NOW_MS + 9));
  const again = await deleteAt(TEST_NOW_MS + 10);

  assert.equal(edit.status, 200);
  assert.deepEqual(await edit.json(), await again.json());
  assert.deepEqual(storedRow(), marker);
  const range = 'from_ms=0&until_ms=9000000000000';
  const listed = await ada.api('GET', `/weigh-ins?baby_id=${baby_id}&${range}`);
  assert.deepEqual(await listed.json(), { weigh_ins: [] });
});

test('a deletion older than the last edit does not overwrite it', async (t) => {
  const { deleteAt, storedRow } = await serverWithWeighIn(t);
  const before = storedRow();
  const response = await deleteAt(TEST_NOW_MS - 1);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /"is_deleted":false/);
  assert.deepEqual(storedRow(), before);
});

test('a deletion made in the same millisecond as the last edit deletes', async (t) => {
  const { deleteAt, storedRow } = await serverWithWeighIn(t);
  await deleteAt(TEST_NOW_MS);
  assert.equal(storedRow()?.is_deleted, 1);
});

test('a deletion is refused without its time, from the far future, or of nothing', async (t) => {
  const { ada, id, deleteAt, storedRow } = await serverWithWeighIn(t);
  assert.equal((await ada.api('DELETE', `/weigh-ins/${id}`)).status, 400);
  assert.equal((await deleteAt(TEST_NOW_MS * 2)).status, 400);
  const unknown = await ada.api('DELETE', `/weigh-ins/${randomUUID()}?updated_at_ms=1`);
  assert.equal(unknown.status, 404);
  assert.equal(storedRow()?.is_deleted, 0);
});
