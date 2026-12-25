import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import type { BackupStorage, Clock, Database } from '../ports/index.ts';
import { checkUsable, countRows } from './check-database.ts';
import { inScratchFolder } from './scratch-folder.ts';

interface RestoreOptions {
  /** The UTC day of a backup, such as 2026-01-02, or the path of a backup already downloaded. */
  from: string;
  /** Needed for a day. */
  storage: BackupStorage | undefined;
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
  /** Where the database that was replaced is kept. */
  replaced_path: string | undefined;
}

/**
 * Puts a backup in place as the database at `database_path`. The backup is checked first, so one
 * that is damaged changes nothing. SQLite does the replacing, under its own locks, so a server that
 * has the file open sees either the old database or the restored one.
 */
export function restoreBackup({
  from,
  storage,
  database_path,
  may_replace,
  newest_version,
  clock,
  openDatabase,
}: RestoreOptions): Promise<Restored> {
  return inScratchFolder(async (folder) => {
    const is_replacing = existsSync(database_path);
    if (is_replacing && !may_replace) {
      throw new Error(`There is already a file at ${database_path}. Nothing was changed.`);
    }

    const backup_path = await findBackup(from, storage, folder);
    const backup = openDatabase(backup_path);
    try {
      checkUsable(backup, newest_version);
      let replaced_path: string | undefined;
      if (is_replacing) {
        const stamp = clock.now().toISOString().replace(/\D/g, '');
        replaced_path = `${database_path}.replaced-${stamp}`;
        await copyDatabase(openDatabase(database_path), replaced_path);
      } else {
        await mkdir(dirname(database_path), { recursive: true });
      }
      await backup.copyTo(database_path);

      const restored = openDatabase(database_path);
      try {
        checkUsable(restored, newest_version);
        return { row_counts: countRows(restored), replaced_path };
      } finally {
        restored.close();
      }
    } finally {
      backup.close();
    }
  });
}

async function findBackup(
  from: string,
  storage: BackupStorage | undefined,
  folder: string,
): Promise<string> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) {
    if (!existsSync(from)) throw new Error(`${from} is neither a day nor a file.`);
    return from;
  }
  if (storage === undefined) throw new Error('BACKUP_CONTAINER_URL is not set.');
  const backup_path = join(folder, 'backup.db');
  await storage.download(`${from}.db`, backup_path);
  return backup_path;
}

async function copyDatabase(database: Database, path: string): Promise<void> {
  try {
    await database.copyTo(path);
  } finally {
    database.close();
  }
}
