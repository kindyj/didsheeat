// Restores a backup of the database. docs/hosting.md says when and how. In the deployed app:
//   node server/src/restore-backup.js <day or file> <database file> [--replace]
import { parseArgs } from 'node:util';

import { restoreBackup } from './backups/index.ts';
import { MIGRATIONS } from './migrations.ts';
import { azureBlobStorage } from './ports/azure-blob-storage.ts';
import { openSqliteDatabase } from './ports/sqlite-database.ts';
import { systemClock } from './ports/system-clock.ts';
import { parseSettings } from './settings.ts';

const USAGE = 'Usage: restore-backup <day such as 2026-01-02, or file> <database file> [--replace]';

try {
  const { values, positionals } = parseArgs({
    options: { replace: { type: 'boolean', default: false } },
    allowPositionals: true,
  });
  const [from, database_path, ...others] = positionals;
  if (from === undefined || database_path === undefined || others.length > 0) {
    throw new Error(USAGE);
  }
  const { backup_container } = parseSettings(process.env);
  const { row_counts, replaced_path } = await restoreBackup({
    from,
    storage: backup_container && azureBlobStorage({ ...backup_container, clock: systemClock }),
    database_path,
    may_replace: values.replace,
    newest_version: MIGRATIONS.length,
    clock: systemClock,
    openDatabase: openSqliteDatabase,
  });
  console.log('Rows in each table:', row_counts);
  if (replaced_path !== undefined)
    console.log(`The database it replaced is kept: ${replaced_path}`);
  console.log(`RESTORED ${from} to ${database_path}, and checked.`);
} catch (error) {
  console.error('NOT RESTORED:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
