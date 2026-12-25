import { existsSync } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

import type { Clock, Database } from '../ports/index.ts';
import { checkUsable, countRows, type KnownSchema, quoted } from './check-database.ts';
import { countRowsInCopy } from './old-database.ts';
import { takeLock } from './restore-lock.ts';
import { inScratchFolder } from './scratch-folder.ts';
import {
  COMPANIONS,
  filesBeside,
  pathBeside,
  planSwap,
  swapIn,
  unfinishedFiles,
} from './swap-files.ts';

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
  /** Why the accounts cannot be taken from the database from before. Absent when they can. */
  accounts_missing: string | undefined;
}

interface Outcome extends Restored {
  /** What this restore should have deleted and could not, each with the reason. */
  not_deleted: string[];
}

/**
 * Puts a backup in place as the database at `database_path`, without its sessions and mailed links.
 * The restored file is written beside the old one and checked there, so a backup that cannot be
 * used changes nothing. The old file is moved aside as it is, so it may be damaged.
 */
export async function restoreBackup({
  backup_path,
  database_path,
  may_replace,
  keep_path,
  clock,
  ...known
}: RestoreOptions): Promise<Outcome> {
  const stamp = clock.now().toISOString().replace(/\D/g, '');
  const new_path = pathBeside(database_path, 'restoring', stamp);
  if (!existsSync(backup_path)) throw new Error(`There is no file at ${backup_path}.`);
  await mkdir(dirname(database_path), { recursive: true });
  const lock_path = await takeLock(database_path);

  const not_deleted: string[] = [];
  const done: { restored?: Restored; failure?: Error } = {};
  try {
    await inScratchFolder('restore', async (folder) => {
      done.restored = await restoreIn(folder);
    });
  } catch (error) {
    // Once the restored file is in place, only the deletion of the scratch folder can fail.
    if (done.restored) not_deleted.push(reasonOf(error));
    else done.failure = error instanceof Error ? error : new Error(String(error));
  }
  const leftovers = done.restored
    ? unfinishedFiles(database_path)
    : COMPANIONS.map((ending) => new_path + ending);
  for (const path of [...leftovers, lock_path]) {
    try {
      await rm(path, { force: true });
    } catch (error) {
      not_deleted.push(`${path}: ${reasonOf(error)}`);
    }
  }
  if (done.restored) return { ...done.restored, not_deleted };
  const reasons = [reasonOf(done.failure), ...not_deleted.map((line) => `Not deleted: ${line}`)];
  throw new Error(reasons.join('\n'), { cause: done.failure });

  async function restoreIn(folder: string): Promise<Restored> {
    const files_before = filesBeside(database_path, new_path);
    const swap = planSwap({ database_path, may_replace, keep_path, stamp });
    if (swap.replaces_restored) await refuseUnlessRestored(folder);

    const prepared_path = join(folder, 'prepared.db');
    await withDatabase('The backup', backup_path, async (backup) => {
      checkUsable(backup, known);
      await backup.copyTo(prepared_path);
    });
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

    if (filesBeside(database_path, new_path) !== files_before) {
      throw new Error(
        `The files beside ${database_path} changed meanwhile. Is a server or another restore using them? Nothing was replaced.`,
      );
    }
    await swapIn(new_path, database_path, swap);
    const { kept_path } = swap;
    return { ...checked, kept_path, accounts_missing: await whyNoAccounts(kept_path, folder) };
  }

  /** A restored file has no sessions until the site is open again. */
  async function refuseUnlessRestored(folder: string): Promise<void> {
    let session_count: number;
    try {
      session_count = await countRowsInCopy(database_path, 'sessions', { folder, ...known });
    } catch (error) {
      throw new Error(
        `The file at ${database_path} cannot be read, so nothing says whether an earlier run put it there. Nothing was changed. Move it to another folder and run the command again. ${reasonOf(error)}`,
        { cause: error },
      );
    }
    if (session_count === 0) return;
    throw new Error(
      [
        `The file at ${database_path} does not look like a restored one: it has sessions.`,
        'Nothing was changed. If the site was open since the earlier restore, this is a new one:',
        `move every file named ${basename(database_path)}.replaced-<number> or`,
        `${basename(database_path)}.nothing-before-<number> to another folder, and run the command`,
        'again without --keep.',
      ].join('\n'),
    );
  }

  /** Never throws, because the restored file is in place by now. */
  async function whyNoAccounts(
    kept_path: string | undefined,
    folder: string,
  ): Promise<string | undefined> {
    if (kept_path === undefined) return 'there was no database before the restore';
    try {
      const count = await countRowsInCopy(kept_path, 'caregivers', { folder, ...known });
      return count === 0 ? 'the database from before the restore has no caregivers' : undefined;
    } catch (error) {
      return `the database from before the restore cannot be read (${reasonOf(error)})`;
    }
  }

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
      throw new Error(`${description}, ${path}, cannot be used: ${reasonOf(error)}`, {
        cause: error,
      });
    }
  }
}

function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
