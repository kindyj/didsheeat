// Restores a downloaded backup of the database. docs/hosting.md says when and how.
//   node server/src/restore-backup.js <backup file> <database file> [--replace [--keep <file>]]
import { parseArgs } from 'node:util';

import { restoreBackup } from './backups/index.ts';
import { MIGRATIONS } from './migrations.ts';
import { openSqliteDatabase } from './ports/sqlite-database.ts';
import { systemClock } from './ports/system-clock.ts';

const USAGE = 'Usage: restore-backup <backup file> <database file> [--replace [--keep <file>]]';

try {
  const { values, positionals } = parseArgs({
    options: { replace: { type: 'boolean', default: false }, keep: { type: 'string' } },
    allowPositionals: true,
  });
  const [backup_path, database_path, ...others] = positionals;
  if (backup_path === undefined || database_path === undefined || others.length > 0) {
    throw new Error(USAGE);
  }
  const { row_counts, emptied_tables, kept_path, accounts_missing, not_deleted } =
    await restoreBackup({
      backup_path,
      database_path,
      may_replace: values.replace,
      keep_path: values.keep,
      migrations: MIGRATIONS,
      clock: systemClock,
      openDatabase: openSqliteDatabase,
    });
  console.log('Rows in each table:', row_counts);
  console.log(`Emptied, so everybody signs in again: ${emptied_tables.join(', ')}`);
  console.log(`The database from before the restore: ${kept_path ?? 'there was none'}`);
  if (accounts_missing !== undefined) {
    console.log(
      `USE THE "PASSWORDS ENDED" COMMANDS in step 7 of the restore: ${accounts_missing}.`,
    );
  }
  for (const line of not_deleted) console.log(`WARNING: could not be deleted: ${line}`);
  console.log(`RESTORED ${backup_path} to ${database_path}, and checked.`);
} catch (error) {
  console.error('NOT RESTORED:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
