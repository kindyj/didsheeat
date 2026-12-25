import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TestContext } from 'node:test';

import { migrate } from '../migrations.ts';
import { azureBlobStorage } from '../ports/azure-blob-storage.ts';
import { movableClock } from '../ports/fixed-clock.ts';
import type { Database } from '../ports/index.ts';
import { openSqliteDatabase } from '../ports/sqlite-database.ts';
import { blobStorageInMemory, TEST_CONTAINER } from './blob-storage.ts';
import { addCaregiver } from './caregivers.ts';
import { addBaby, bottleFeeding, weighIn, wetDiaper } from './entries.ts';
import { interruptibleDatabase } from './interruptible-database.ts';
import { startTestServer, TEST_NOW } from './test-server.ts';

/** A database file in use by a server, with a baby's entries in it, and a place to keep backups. */
export async function serverWithEntries(t: TestContext) {
  const folder = await mkdtemp(join(tmpdir(), 'didsheeat-backups-'));
  const database_path = join(folder, 'live.db');
  const database = interruptibleDatabase(openSqliteDatabase(database_path));
  migrate(database);
  const server = await startTestServer({ database });
  t.after(async () => {
    await server.stop();
    database.close();
    await rm(folder, { recursive: true, maxRetries: 5 });
  });

  const caregiver = addCaregiver({ ...server, database }, 'parent@example.com');
  const baby_id = await addBaby(caregiver);
  const save = async (path: string, entry: unknown) => {
    const response = await caregiver.api('PUT', `/${path}/${randomUUID()}`, entry);
    assert.equal(response.status, 200);
  };
  await save('feedings', bottleFeeding(baby_id));
  await save('diapers', wetDiaper(baby_id));
  await save('weigh-ins', weighIn(baby_id));

  const clock = movableClock(TEST_NOW);
  const blobs = blobStorageInMemory(clock.now);
  const storage = azureBlobStorage({ ...TEST_CONTAINER, clock, sendRequest: blobs.sendRequest });
  return {
    folder,
    database,
    database_path,
    clock,
    blobs,
    storage,
    addFeeding: () => save('feedings', bottleFeeding(baby_id)),
  };
}

/** Everything a database holds: its schema, its version and every row of every table. */
export function everythingIn(database: Database) {
  const schema = database.all('SELECT type, name, sql FROM sqlite_schema ORDER BY name');
  const tables = schema.filter(({ type }) => type === 'table').map(({ name }) => String(name));
  return {
    schema,
    version: database.get('PRAGMA user_version'),
    rows: Object.fromEntries(
      tables.map((name) => [
        name,
        database
          .all(`SELECT * FROM "${name}"`)
          .map((row) => JSON.stringify(row))
          .toSorted(),
      ]),
    ),
  };
}

export function everythingInFile(path: string) {
  const database = openSqliteDatabase(path);
  try {
    return everythingIn(database);
  } finally {
    database.close();
  }
}
