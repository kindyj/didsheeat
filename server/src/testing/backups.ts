import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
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
import { newTestFolder } from './test-folder.ts';

/** A database file in use by a server, with a baby's entries in it, and a place to keep backups. */
export async function serverWithEntries(t: TestContext) {
  const folder = await newTestFolder();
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
  const storage = azureBlobStorage({
    ...{ ...TEST_CONTAINER, clock, sendRequest: blobs.sendRequest },
    log_error: (error) => assert.fail(String(error)),
  });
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

/** Every table that holds a session or a mailed link. A new one has to be added here. */
export const TOKEN_TABLES = ['invitations', 'password_resets', 'sessions', 'sign_ups'];

/** Gives every such table a row, so that a test can tell whether it was emptied. */
export function addTokens(database: Database): void {
  const { id, household_id } = database.get('SELECT id, household_id FROM caregivers') ?? {};
  const ids = new Map([
    ['caregiver_id', String(id)],
    ['invited_by_caregiver_id', String(id)],
    ['household_id', String(household_id)],
  ]);
  for (const table of TOKEN_TABLES) {
    const columns = database.all(`SELECT name, type FROM pragma_table_info('${table}')`);
    const values = columns.map(({ name, type }) => {
      if (type === 'INTEGER') return 1;
      return ids.get(String(name)) ?? `test ${String(name)}`;
    });
    database.run(`INSERT INTO ${table} VALUES (${columns.map(() => '?').join()})`, ...values);
  }
}

/** What a restore should give for a database that held this. */
export function withoutTokens(everything: ReturnType<typeof everythingIn>) {
  const emptied = Object.fromEntries(TOKEN_TABLES.map((name) => [name, []]));
  return { ...everything, rows: { ...everything.rows, ...emptied } };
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
          .all(`SELECT * FROM "${name.replaceAll('"', '""')}"`)
          .map((row) => JSON.stringify(row))
          .toSorted(),
      ]),
    ),
  };
}

/** Opens a database file for `work`, and closes it however `work` ends: Windows deletes no open file. */
export function inDatabaseFile<T>(path: string, work: (database: Database) => T): T {
  const database = openSqliteDatabase(path);
  try {
    return work(database);
  } finally {
    database.close();
  }
}

export const everythingInFile = (path: string) => inDatabaseFile(path, everythingIn);

/**
 * Puts one text in another's place throughout a database file that nothing has open. It can change
 * the schema as no statement of SQL may: SQLite can be set to refuse a write to its own tables, and
 * newer versions of Node set it so. The file stays whole, so only what the text says is wrong with it.
 */
export function rewriteDatabaseFile(path: string, old_text: string, new_text: string): void {
  assert.equal(new_text.length, old_text.length, 'Another length would damage the file.');
  const before = readFileSync(path, 'latin1');
  const after = before.replaceAll(old_text, new_text);
  assert.notEqual(after, before, `"${old_text}" is not in the file.`);
  writeFileSync(path, after, 'latin1');
  const checked = inDatabaseFile(path, (database) => database.get('PRAGMA integrity_check'));
  assert.equal(checked?.integrity_check, 'ok');
}

/** Makes the tables delete a row where this server's own would only empty the column. */
export const alterTables = (path: string) =>
  rewriteDatabaseFile(path, 'ON DELETE SET NULL', 'ON DELETE CASCADE ');
