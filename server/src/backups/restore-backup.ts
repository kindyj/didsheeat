import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import type { Clock, Database } from '../ports/index.ts';
import { checkUsable, countRows } from './check-database.ts';
import { inScratchFolder } from './scratch-folder.ts';

interface RestoreOptions {
  /** The backup, already downloaded. It is not changed. */
  backup_path: string;
  /** The file to restore into. */
  database_path: string;
  /** Whether a database already there may be replaced. A copy of it is kept beside it. */
  may_replace: boolean;
  /** The number of migrations this server knows. */
  newest_version: number;
  clock: Clock;
  openDatabase: (path: string) => Database;
}

interface Restored {
  /** How many rows each table has, by its name. */
  row_counts: Record<string, number>;
  /** The tables that were emptied. */
  emptied_tables: string[];
  /** Where the database that was replaced is kept. */
  replaced_path: string | undefined;
}

/**
 * Puts a backup in place as the database at `database_path`, without its sessions and mailed links.
 * The backup is checked first, so one that is damaged changes nothing. SQLite does the replacing,
 * under its own locks, so a server that has the file open sees either the old database or the
 * restored one.
 */
export function restoreBackup({
  backup_path,
  database_path,
  may_replace,
  newest_version,
  clock,
  openDatabase,
}: RestoreOptions): Promise<Restored> {
  return inScratchFolder(async (folder) => {
    if (!existsSync(backup_path)) throw new Error(`There is no file at ${backup_path}.`);
    const is_replacing = existsSync(database_path);
    if (is_replacing && !may_replace) {
      throw new Error(`There is already a file at ${database_path}. Nothing was changed.`);
    }

    const prepared_path = join(folder, 'prepared.db');
    await withDatabase(openDatabase(backup_path), async (backup) => {
      checkUsable(backup, newest_version);
      await backup.copyTo(prepared_path);
    });

    return withDatabase(openDatabase(prepared_path), async (prepared) => {
      const emptied_tables = endSessionsAndLinks(prepared);
      let replaced_path: string | undefined;
      if (is_replacing) {
        const stamp = clock.now().toISOString().replace(/\D/g, '');
        const kept_path = `${database_path}.replaced-${stamp}`;
        await withDatabase(openDatabase(database_path), (replaced) => replaced.copyTo(kept_path));
        replaced_path = kept_path;
      } else {
        await mkdir(dirname(database_path), { recursive: true });
      }
      await prepared.copyTo(database_path);

      const row_counts = await withDatabase(openDatabase(database_path), async (restored) => {
        checkUsable(restored, newest_version);
        return countRows(restored);
      });
      return { row_counts, emptied_tables, replaced_path };
    });
  });
}

/**
 * Empties every table that keeps the hash of a token: a session, or a link that was mailed. One that
 * has been used or ended since the backup would otherwise work again.
 */
function endSessionsAndLinks(database: Database): string[] {
  const tables = database
    .all(
      `SELECT tables.name FROM sqlite_schema AS tables, pragma_table_info(tables.name) AS columns
       WHERE tables.type = 'table' AND columns.name = 'token_hash' ORDER BY tables.name`,
    )
    .map(({ name }) => String(name));
  database.exec(`${tables.map((name) => `DELETE FROM "${name}";`).join('')} VACUUM;`);
  return tables;
}

/** Gives the database to `work`, and closes it however `work` ends. */
async function withDatabase<T>(
  database: Database,
  work: (database: Database) => Promise<T>,
): Promise<T> {
  try {
    return await work(database);
  } finally {
    database.close();
  }
}
