import { existsSync, readdirSync, statSync } from 'node:fs';
import { rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';

import { reasonOf } from '../reason-of.ts';

/** What SQLite keeps beside a database file. Left there, it would be applied to the next one. */
export const COMPANIONS = ['', '-journal', '-wal', '-shm'];

const OWN_ENDING =
  /^(?:-journal|-wal|-shm|\.(?:restoring|replaced|nothing-before|set-aside|restore-lock).*)?$/;

/**
 * The files a restore leaves beside the database, each with the time of its run in its name:
 * - `restoring`: the new file, until it is put in place.
 * - `replaced`: the database from before the restore.
 * - `nothing-before`: an empty file that says that there was no database before the restore.
 * - `set-aside`: what an earlier run of the same restore had put in place.
 */
type Kind = 'restoring' | 'replaced' | 'nothing-before' | 'set-aside';

interface SwapOptions {
  database_path: string;
  /** Whether a file already there may be replaced. */
  may_replace: boolean;
  /** The `replaced` or `nothing-before` file of an earlier run that this one is to go on with. */
  keep_path: string | undefined;
  /** The time of this run, as in the names of its files. */
  stamp: string;
}

export interface Swap {
  /** The database from before the restore, once the swap is done. Absent when there was none. */
  kept_path: string | undefined;
  /** When the database from before was replaced, or when it was found that there was none. */
  known_since: string;
  /** Where to move each file that is there now. */
  moves: { from: string; to: string }[];
  /** The `nothing-before` file to make. */
  marker_path: string | undefined;
  /** Whether the database there now is taken for one that an earlier run put in place. */
  replaces_restored: boolean;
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
  const pathsOf = (kind: Kind) =>
    stampsBeside(database_path, kind).map((of_stamp) => pathOf(kind, of_stamp));
  const old_files = COMPANIONS.map((ending) => database_path + ending).filter(existsSync);
  const kept = pathsOf('replaced');
  const markers = pathsOf('nothing-before');
  const [in_the_way] = [...old_files, ...kept];
  if (in_the_way !== undefined && !may_replace) {
    throw new Error(`There is already a file at ${in_the_way}. Nothing was changed.`);
  }
  const moveTo = (path: string) =>
    old_files.map((from) => ({ from, to: path + from.slice(database_path.length) }));

  const has_database = existsSync(database_path);
  if (kept.length === 0 && markers.length === 0 && keep_path === undefined) {
    const kept_path = has_database ? pathOf('replaced', stamp) : undefined;
    return {
      kept_path,
      known_since: timeOf(stamp),
      moves: moveTo(kept_path ?? pathOf('set-aside', stamp)),
      marker_path: has_database ? undefined : pathOf('nothing-before', stamp),
      replaces_restored: false,
    };
  }

  // A run that was cut off between its first move and its last has left both of its files.
  const restoring = stampsBeside(database_path, 'restoring');
  const cut_off = has_database ? undefined : kept.find((path) => restoring.includes(stampIn(path)));
  // With files of both kinds, or a file that may be of an older restore, only the owner can tell.
  const unasked = markers.length === 0 ? cut_off : kept.length === 0 ? markers[0] : undefined;
  const chosen =
    keep_path === undefined
      ? unasked
      : [...kept, ...markers].find((path) => resolve(path) === resolve(keep_path));
  if (chosen === undefined) throw new Error(explainKept(database_path));

  // Without the database itself, a journal belongs to the file that the last run that was cut off
  // moved. After any other run nothing says whose it is.
  const last_moved = [...kept, ...pathsOf('set-aside')]
    .filter((path) => restoring.includes(stampIn(path)))
    .toSorted(byTime)
    .at(-1);
  const aside_path = pathOf('set-aside', stamp);
  return {
    kept_path: kept.includes(chosen) ? chosen : undefined,
    known_since: timeOf(stampIn(chosen)),
    moves: moveTo(has_database ? aside_path : (last_moved ?? aside_path)),
    marker_path: undefined,
    replaces_restored: has_database,
  };
}

/** The database's own files and those of restores, except this run's new one, to compare later. */
export function filesBeside(database_path: string, new_path: string): string {
  const folder = dirname(database_path);
  const name_length = basename(database_path).length;
  const names = readdirSync(folder).filter(
    (name) =>
      name.startsWith(basename(database_path)) &&
      !name.startsWith(basename(new_path)) &&
      OWN_ENDING.test(name.slice(name_length)),
  );
  return JSON.stringify(
    names.toSorted().map((name) => {
      const { size, mtimeMs, ino } = statSync(join(folder, name));
      return [name, size, mtimeMs, ino];
    }),
  );
}

/** Moves the old files aside and the new one in. Puts the old ones back if that fails. */
export async function swapIn(
  new_path: string,
  database_path: string,
  { moves, marker_path }: Swap,
): Promise<void> {
  const moved: Swap['moves'] = [];
  try {
    if (marker_path !== undefined) await writeFile(marker_path, '', { flag: 'wx' });
    for (const { from, to } of moves) {
      if (existsSync(to)) throw new Error(`There is already a file at ${to}.`);
      await rename(from, to);
      moved.push({ from, to });
    }
    await rename(new_path, database_path);
  } catch (error) {
    // The database itself last: until it is back, the next run sees that this one was cut off.
    for (const { from, to } of moved.toReversed()) await rename(to, from);
    if (marker_path !== undefined) await rm(marker_path, { force: true });
    throw new Error(
      `The file at ${database_path} could not be replaced. Is a server using it? ${reasonOf(error)}`,
      { cause: error },
    );
  }
}

/** The new files of runs that were cut off, which nothing needs once one has succeeded. */
export function unfinishedFiles(database_path: string): string[] {
  return stampsBeside(database_path, 'restoring').flatMap((stamp) =>
    COMPANIONS.map((ending) => pathBeside(database_path, 'restoring', stamp) + ending),
  );
}

const stampIn = (path: string) => path.slice(-17);
const timeOf = (stamp: string) =>
  stamp.replace(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)\d+$/, '$1-$2-$3 $4:$5:$6 UTC');
const byTime = (one: string, other: string) => stampIn(one).localeCompare(stampIn(other));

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

function explainKept(database_path: string): string {
  const lines = (['replaced', 'nothing-before'] as const)
    .flatMap((kind) =>
      stampsBeside(database_path, kind).map((stamp) => ({
        path: pathBeside(database_path, kind, stamp),
        what: kind === 'replaced' ? 'replaced' : 'there was no database',
      })),
    )
    .toSorted((one, other) => byTime(one.path, other.path))
    .map(({ path, what }) => `  ${path}  (${what} at ${timeOf(stampIn(path))})`);
  if (lines.length === 0) {
    return `No file of an earlier restore is kept beside ${database_path}. Nothing was changed.`;
  }
  return [
    'An earlier run kept these files, the oldest first. Nothing was changed.',
    ...lines,
    'The one from before the restore is the oldest since the site was closed.',
    'Run the command again with --replace --keep and the path of that file.',
    'If none is from since then, they are of an earlier restore: move them to another folder',
    'or delete them, and run the command again without --keep.',
  ].join('\n');
}
