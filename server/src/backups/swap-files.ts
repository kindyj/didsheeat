import { existsSync, readdirSync } from 'node:fs';
import { rename, rm } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';

/** What SQLite keeps beside a database file. Left there, it would be applied to the next one. */
export const COMPANIONS = ['', '-journal', '-wal', '-shm'];

/**
 * The files a restore leaves beside the database, each with the time of its run in its name:
 * - `restoring`: the new file, until it is put in place.
 * - `replaced`: the database from before the restore.
 * - `set-aside`: what an earlier run of the same restore had put in place.
 */
type Kind = 'restoring' | 'replaced' | 'set-aside';

interface SwapOptions {
  database_path: string;
  /** Whether a file already there may be replaced. */
  may_replace: boolean;
  /** The `replaced` file of an earlier run that this one is to go on with. */
  keep_path: string | undefined;
  /** The time of this run, as in the names of its files. */
  stamp: string;
}

export interface Swap {
  /** The database from before the restore, once the swap is done. */
  kept_path: string | undefined;
  /** Where to move each file that is there now. */
  moves: { from: string; to: string }[];
}

export function pathBeside(database_path: string, kind: Kind, stamp: string): string {
  return `${database_path}.${kind}-${stamp}`;
}

/**
 * Decides which file is the one from before the restore, and where the files there now go. Throws,
 * naming every candidate, when only the owner can tell. Changes nothing.
 */
export function planSwap({ database_path, may_replace, keep_path, stamp }: SwapOptions): Swap {
  const pathOf = (kind: Kind, of_stamp: string) => pathBeside(database_path, kind, of_stamp);
  const old_files = COMPANIONS.map((ending) => database_path + ending).filter(existsSync);
  const kept = stampsBeside(database_path, 'replaced');
  const [in_the_way] = [...old_files, ...kept.map((of_stamp) => pathOf('replaced', of_stamp))];
  if (in_the_way !== undefined && !may_replace) {
    throw new Error(`There is already a file at ${in_the_way}. Nothing was changed.`);
  }
  const moveTo = (path: string) =>
    old_files.map((from) => ({ from, to: path + from.slice(database_path.length) }));

  const has_database = existsSync(database_path);
  if (kept.length === 0 && keep_path === undefined) {
    const kept_path = has_database ? pathOf('replaced', stamp) : undefined;
    return { kept_path, moves: moveTo(kept_path ?? pathOf('set-aside', stamp)) };
  }

  // A run that was cut off between its first move and its last has left both of its files.
  const restoring = stampsBeside(database_path, 'restoring');
  const cut_off = has_database ? undefined : kept.find((of_stamp) => restoring.includes(of_stamp));
  const chosen =
    keep_path === undefined
      ? cut_off
      : kept.find((of_stamp) => resolve(pathOf('replaced', of_stamp)) === resolve(keep_path));
  if (chosen === undefined) throw new Error(explainKept(database_path, kept));

  const kept_path = pathOf('replaced', chosen);
  if (has_database) return { kept_path, moves: moveTo(pathOf('set-aside', stamp)) };
  // Without the database itself, what is left of it belongs to the file that was moved last.
  const last_kept = kept.at(-1) ?? chosen;
  const last_aside = stampsBeside(database_path, 'set-aside').at(-1) ?? '';
  const last =
    last_aside > last_kept ? pathOf('set-aside', last_aside) : pathOf('replaced', last_kept);
  return { kept_path, moves: moveTo(last) };
}

/** Moves the old files aside and the new one in. Puts the old ones back if that fails. */
export async function swapIn(
  new_path: string,
  database_path: string,
  moves: Swap['moves'],
): Promise<void> {
  const moved: Swap['moves'] = [];
  try {
    for (const { from, to } of moves) {
      if (existsSync(to)) throw new Error(`There is already a file at ${to}.`);
      await rename(from, to);
      moved.push({ from, to });
    }
    await rename(new_path, database_path);
  } catch (error) {
    for (const { from, to } of moved) await rename(to, from);
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(
      `The file at ${database_path} could not be replaced. Is a server using it? ${reason}`,
      { cause: error },
    );
  }
}

/** Deletes the new files of runs that were cut off, which nothing needs once one has succeeded. */
export async function deleteUnfinished(database_path: string): Promise<void> {
  for (const stamp of stampsBeside(database_path, 'restoring')) {
    for (const ending of COMPANIONS) {
      await rm(pathBeside(database_path, 'restoring', stamp) + ending, { force: true });
    }
  }
}

/** The times in the names of these files, the oldest first. */
function stampsBeside(database_path: string, kind: Kind): string[] {
  const folder = dirname(database_path);
  if (!existsSync(folder)) return [];
  const start = pathBeside(basename(database_path), kind, '');
  return readdirSync(folder)
    .filter((name) => name.startsWith(start))
    .map((name) => name.slice(start.length))
    .filter((stamp) => /^\d{17}$/.test(stamp))
    .toSorted();
}

function explainKept(database_path: string, kept: string[]): string {
  if (kept.length === 0) return `No file of an earlier restore is kept beside ${database_path}.`;
  const lines = kept.map((stamp) => {
    const time = stamp.replace(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)\d+$/, '$1-$2-$3 $4:$5:$6');
    return `  ${pathBeside(database_path, 'replaced', stamp)}  (replaced at ${time} UTC)`;
  });
  return [
    'An earlier run kept these files, the oldest first. Nothing was changed.',
    ...lines,
    'The one from before the restore is the oldest that was replaced since the site was closed.',
    'Run the command again with --replace --keep and the path of that file.',
    'If none was replaced since then, they are of an earlier restore: move them to another folder',
    'or delete them, and run the command again without --keep.',
  ].join('\n');
}
