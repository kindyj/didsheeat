// Restores a downloaded backup of the database. docs/hosting.md says when and how.
//   node server/src/restore-backup.js <backup file> <database file> [--replace]
import { parseArgs } from 'node:util';

import { restoreBackup } from './backups/index.ts';
import { MIGRATIONS } from './migrations.ts';
import { openSqliteDatabase } from './ports/sqlite-database.ts';
import { systemClock } from './ports/system-clock.ts';

const USAGE = 'Usage: restore-backup <backup file> <database file> [--replace]';

try {
  const { values, positionals } = parseArgs({
    options: { replace: { type: 'boolean', default: false } },
    allowPositionals: true,
  });
  const [backup_path, database_path, ...others] = positionals;
  if (backup_path === undefined || database_path === undefined || others.length > 0) {
    throw new Error(USAGE);
  }
  const { row_counts, emptied_tables, replaced_path } = await restoreBackup({
    backup_path,
    database_path,
    may_replace: values.replace,
    newest_version: MIGRATIONS.length,
    clock: systemClock,
    openDatabase: openSqliteDatabase,
  });
  console.log('Rows in each table:', row_counts);
  console.log(`Emptied, so everybody signs in again: ${emptied_tables.join(', ')}`);
  if (replaced_path !== undefined)
    console.log(`The database it replaced is kept: ${replaced_path}`);
  console.log(`RESTORED ${backup_path} to ${database_path}, and checked.`);
} catch (error) {
  console.error('NOT RESTORED:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
