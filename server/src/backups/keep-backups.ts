import type { BackupStorage, Clock, Database, SavedBackup } from '../ports/index.ts';
import { takeBackup } from './take-backup.ts';

const HOUR_MS = 60 * 60 * 1000;
/** A backup older than this is not recent. */
const RECENT_MS = 48 * HOUR_MS;
/** How long to wait after a backup failed, because each try copies the whole database. */
const TRY_AGAIN_MS = HOUR_MS;
/** No SQLite database is smaller: it has at least one page, of at least this size. */
const SMALLEST_DATABASE_BYTES = 512;

export interface KeeperOptions {
  database: Database;
  clock: Clock;
  storage: BackupStorage;
  log_error: (error: unknown) => void;
}

/** Named after its UTC day, with a number when that name was taken by a file that is no backup. */
const BACKUP_NAME = /^(\d{4}-\d{2}-\d{2})(?:-\d+)?\.db$/;

/**
 * Keeps one backup for each UTC day. What it knows of the last one it asks the storage at every
 * check, so a restart forgets nothing, and a storage that cannot be read counts as no backup.
 */
export function backupKeeper({ database, clock, storage, log_error }: KeeperOptions) {
  const stopping = new AbortController();
  const { signal } = stopping;
  let last_backup_at_ms: number | undefined;
  let last_failure_at_ms: number | undefined;
  let current_check: Promise<void> | undefined;

  const isRecent = () =>
    last_backup_at_ms !== undefined && clock.now().getTime() - last_backup_at_ms <= RECENT_MS;

  /** Whether it can be a backup of this server: by its size, and saved on the day in its name. */
  const counts = ({ name, saved_at, size_bytes }: SavedBackup) =>
    dayOf(name) === dayAt(saved_at) &&
    size_bytes >= SMALLEST_DATABASE_BYTES &&
    saved_at <= clock.now();

  async function listSaved(): Promise<SavedBackup[]> {
    try {
      const saved = await storage.list(signal);
      const times_ms = saved.filter(counts).map(({ saved_at }) => saved_at.getTime());
      last_backup_at_ms = times_ms.length > 0 ? Math.max(...times_ms) : undefined;
      return saved;
    } catch (error) {
      last_backup_at_ms = undefined;
      throw error;
    }
  }

  async function keepTodaysBackup() {
    const now_ms = clock.now().getTime();
    const today = dayAt(new Date(now_ms));
    const saved = await listSaved();
    if (saved.some((backup) => counts(backup) && dayOf(backup.name) === today)) return;
    if (last_failure_at_ms !== undefined && now_ms - last_failure_at_ms < TRY_AGAIN_MS) return;
    try {
      await takeBackup(freeName(today, saved), { database, storage, signal });
      last_backup_at_ms = now_ms;
      last_failure_at_ms = undefined;
    } catch (error) {
      last_failure_at_ms = now_ms;
      throw error;
    }
  }

  async function checkOnce(): Promise<void> {
    try {
      await keepTodaysBackup();
    } catch (error) {
      if (!signal.aborted) log_error(error);
    }
    if (!isRecent() && !signal.aborted) {
      log_error(new Error('NO RECENT BACKUP: no backup of the last two days is known.'));
    }
  }

  return {
    /** Whether the last backup succeeded within two days, as far as is known for certain. */
    isRecent,
    /** Takes today's backup unless there is one. It never throws: what is wrong goes to the log. */
    check(): Promise<void> {
      if (signal.aborted) return Promise.resolve();
      current_check ??= checkOnce().finally(() => (current_check = undefined));
      return current_check;
    },
    /** Breaks off a backup under way, and resolves once nothing of it is left on this machine. */
    async stop(): Promise<void> {
      stopping.abort();
      await current_check;
    },
  };
}

/** The UTC day, such as `2026-01-02`. */
function dayAt(time: Date): string {
  return time.toISOString().slice(0, 10);
}

function dayOf(name: string): string | undefined {
  return BACKUP_NAME.exec(name)?.[1];
}

/** The day's own name, or the first with a number that nothing in the storage has. */
function freeName(day: string, saved: SavedBackup[]): string {
  const taken = new Set(saved.map(({ name }) => name));
  let name = `${day}.db`;
  for (let number = 2; taken.has(name); number += 1) name = `${day}-${number}.db`;
  return name;
}
