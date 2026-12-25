import { existsSync } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import type { Clock, Database } from '../ports/index.ts';
import { checkUsable, countRows, type KnownSchema, quoted } from './check-database.ts';
import { inScratchFolder } from './scratch-folder.ts';
import { COMPANIONS, deleteUnfinished, pathBeside, planSwap, swapIn } from './swap-files.ts';

interface RestoreOptions extends KnownSchema {
  /** The backup, already downloaded. It is not changed. */
  backup_path: string;
  /** The file to restore into. No server may have it open. */
  database_path: string;
  /** Whether a file already there may be replaced. It is kept beside the new one. */
  may_replace: boolean;
  /** The kept file of an earlier run of this restore, to go on with. */
  keep_path?: string | undefined;
  clock: Clock;
}

interface Restored {
  /** How many rows each table has, by its name. */
  row_counts: Record<string, number>;
  /** The tables that were emptied. */
  emptied_tables: string[];
  /** The database from before the restore. Absent when there was none. */
  kept_path: string | undefined;
}

/**
 * Puts a backup in place as the database at `database_path`, without its sessions and mailed links.
 * The restored file is written beside the old one and checked there, so a backup that cannot be
 * used changes nothing. The old file is moved aside as it is, so it may be damaged.
 */
export function restoreBackup({
  backup_path,
  database_path,
  may_replace,
  keep_path,
  clock,
  ...known
}: RestoreOptions): Promise<Restored> {
  const stamp = clock.now().toISOString().replace(/\D/g, '');
  const new_path = pathBeside(database_path, 'restoring', stamp);

  return inScratchFolder('restore', async (folder) => {
    if (!existsSync(backup_path)) throw new Error(`There is no file at ${backup_path}.`);
    const { kept_path, moves } = planSwap({ database_path, may_replace, keep_path, stamp });

    const prepared_path = join(folder, 'prepared.db');
    await withDatabase('The backup', backup_path, async (backup) => {
      checkUsable(backup, known);
      await backup.copyTo(prepared_path);
    });
    await mkdir(dirname(database_path), { recursive: true });
    try {
      await withDatabase('The prepared copy', prepared_path, async (prepared) => {
        // A session or link that has ended since the backup would otherwise work again.
        const { token_tables } = checkUsable(prepared, known);
        for (const name of token_tables) prepared.run(`DELETE FROM ${quoted(name)}`);
        // The host's disk cannot carry a write-ahead log, and a backup may ask for one.
        prepared.exec('PRAGMA journal_mode = DELETE; VACUUM;');
        await prepared.copyTo(new_path);
      });
      const checked = await withDatabase('The restored database', new_path, async (restored) => {
        const { tables, token_tables } = checkUsable(restored, known);
        const row_counts = countRows(restored, tables);
        const filled = token_tables.filter((name) => row_counts[name] !== 0);
        if (filled.length > 0) throw new Error(`There are still rows in ${filled.join(', ')}.`);
        if (restored.get('PRAGMA journal_mode')?.journal_mode !== 'delete') {
          throw new Error('It does not use a rollback journal.');
        }
        return { row_counts, emptied_tables: token_tables };
      });
      await swapIn(new_path, database_path, moves);
      await deleteUnfinished(database_path);
      return { ...checked, kept_path };
    } finally {
      for (const ending of COMPANIONS) await rm(new_path + ending, { force: true });
    }
  });

  /** Gives the database to `work`, closes it however `work` ends, and says which file failed. */
  async function withDatabase<T>(
    description: string,
    path: string,
    work: (database: Database) => Promise<T>,
  ): Promise<T> {
    try {
      const database = known.openDatabase(path);
      try {
        return await work(database);
      } finally {
        database.close();
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(`${description}, ${path}, cannot be used: ${reason}`, { cause: error });
    }
  }
}
