import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { TestContext } from 'node:test';

import { restoreBackup, startBackups } from '../backups/index.ts';
import { MIGRATIONS } from '../migrations.ts';
import { openSqliteDatabase } from '../ports/sqlite-database.ts';
import { addTokens, everythingIn, serverWithEntries } from './backups.ts';

export const BACKUP = '2026-01-02.db';

export const failOnError = (error: unknown) => assert.fail(String(error));

/** A server whose database has been backed up, the downloaded backup, and what it held then. */
export async function backedUpServer(t: TestContext) {
  const site = await serverWithEntries(t);
  addTokens(site.database);
  const openDatabase = openSqliteDatabase;
  const backups = startBackups({ ...site, log_error: failOnError });
  const limit = AbortSignal.timeout(30_000);
  while (!backups.isRecent()) {
    limit.throwIfAborted();
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  await backups.stop();
  const backup_path = join(site.folder, 'downloaded.db');
  await writeFile(backup_path, site.blobs.contents(BACKUP));
  const restore = (change: Partial<Parameters<typeof restoreBackup>[0]> = {}) =>
    restoreBackup({
      backup_path,
      database_path: join(site.folder, 'restored', 'new.db'),
      may_replace: false,
      migrations: MIGRATIONS,
      clock: site.clock,
      openDatabase,
      ...change,
    });
  return { ...site, backup_path, restore, at_backup: everythingIn(site.database) };
}
