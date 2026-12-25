import { existsSync } from 'node:fs';
import { mkdir, readdir, rename, rm } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

import type { Clock, Database } from '../ports/index.ts';
import { checkUsable, countRows, type KnownSchema, quoted } from './check-database.ts';
import { inScratchFolder } from './scratch-folder.ts';

interface RestoreOptions extends KnownSchema {
  /** The backup, already downloaded. It is not changed. */
  backup_path: string;
  /** The file to restore into. No server may have it open. */
  database_path: string;
  /** Whether a file already there may be replaced. It is kept beside the new one. */
  may_replace: boolean;
  clock: Clock;
}

interface Restored {
  /** How many rows each table has, by its name. */
  row_counts: Record<string, number>;
  /** The tables that were emptied. */
  emptied_tables: string[];
  /** Where the file that was replaced is kept. */
  replaced_path: string | undefined;
}

/** What SQLite keeps beside a database file. Left there, it would be applied to the next one. */
const COMPANIONS = ['', '-journal', '-wal', '-shm'];

/**
 * Puts a backup in place as the database at `database_path`, without its sessions and mailed links.
 * The restored file is written beside the old one and checked there, so a backup that cannot be
 * used changes nothing. The old file is moved aside as it is, so it may be damaged.
 */
export function restoreBackup({
  backup_path,
  database_path,
  may_replace,
  clock,
  ...known
}: RestoreOptions): Promise<Restored> {
  const stamp = clock.now().toISOString().replace(/\D/g, '');
  const new_path = `${database_path}.restoring-${stamp}`;

  return inScratchFolder('restore', async (folder) => {
    if (!existsSync(backup_path)) throw new Error(`There is no file at ${backup_path}.`);
    const old_files = COMPANIONS.map((ending) => database_path + ending).filter(existsSync);
    if (old_files.length > 0 && !may_replace) {
      throw new Error(`There is already a file at ${old_files[0]}. Nothing was changed.`);
    }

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
      const replaced_path = await whereToKeep(database_path, stamp);
      await swapIn(new_path, { database_path, replaced_path, old_files });
      return { ...checked, replaced_path: existsSync(replaced_path) ? replaced_path : undefined };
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

/**
 * The path that the old file is moved to. When a run was cut off after it had moved the file and
 * before what SQLite keeps beside it, that is the path the file has already, so that they stay
 * together.
 */
async function whereToKeep(database_path: string, stamp: string): Promise<string> {
  const start = `${basename(database_path)}.replaced-`;
  if (
    !existsSync(database_path) &&
    COMPANIONS.some((ending) => existsSync(database_path + ending))
  ) {
    const kept = (await readdir(dirname(database_path)))
      .filter((name) => name.startsWith(start) && /^\d+$/.test(name.slice(start.length)))
      .toSorted();
    const newest = kept.at(-1);
    if (newest !== undefined) return join(dirname(database_path), newest);
  }
  return `${database_path}.replaced-${stamp}`;
}

/** Moves the old files aside and the new one in. Puts the old ones back if that fails. */
async function swapIn(
  new_path: string,
  paths: { database_path: string; replaced_path: string; old_files: string[] },
): Promise<void> {
  const { database_path, replaced_path, old_files } = paths;
  const moved: { from: string; to: string }[] = [];
  try {
    for (const from of old_files) {
      const to = replaced_path + from.slice(database_path.length);
      if (existsSync(to)) throw new Error(`There is already a file at ${to}.`);
      await rename(from, to);
      moved.push({ from, to });
    }
    await rename(new_path, database_path);
  } catch (error) {
    for (const { from, to } of moved) await rename(to, from);
    throw new Error(`The file at ${database_path} could not be replaced. Is a server using it?`, {
      cause: error,
    });
  }
}
