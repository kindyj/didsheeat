import type { BackupStorage, Clock, Database } from '../ports/index.ts';
import { takeBackup } from './take-backup.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
/** A backup older than this is not recent. */
const RECENT_MS = 2 * DAY_MS;

export interface KeeperOptions {
  database: Database;
  clock: Clock;
  storage: BackupStorage;
  openDatabase: (path: string) => Database;
  log_error: (error: unknown) => void;
}

/** The name of the one backup of a UTC day, such as `2026-01-02.db`. */
function backupName(instant_ms: number): string {
  return `${new Date(instant_ms).toISOString().slice(0, 10)}.db`;
}

/**
 * Keeps one backup for each UTC day. What it knows of the last one it asks the storage at every
 * check, so a restart forgets nothing, and a storage that cannot be read counts as no backup.
 */
export function backupKeeper({ clock, storage, log_error, ...source }: KeeperOptions) {
  let last_backup_at_ms: number | undefined;
  let is_checking = false;

  const isRecent = () =>
    last_backup_at_ms !== undefined && clock.now().getTime() - last_backup_at_ms <= RECENT_MS;

  /** When the newer backup of the two days before today was saved. */
  async function findEarlierBackup(now_ms: number): Promise<number | undefined> {
    for (const days of [1, 2]) {
      const saved_at = await storage.savedAt(backupName(now_ms - days * DAY_MS));
      if (saved_at) return saved_at.getTime();
    }
    return undefined;
  }

  async function keepTodaysBackup() {
    const now_ms = clock.now().getTime();
    const todays_name = backupName(now_ms);
    try {
      const todays_backup = await storage.savedAt(todays_name);
      last_backup_at_ms = todays_backup?.getTime() ?? (await findEarlierBackup(now_ms));
      if (todays_backup) return;
    } catch (error) {
      last_backup_at_ms = undefined;
      throw error;
    }
    await takeBackup(todays_name, { storage, ...source });
    last_backup_at_ms = now_ms;
  }

  return {
    /** Whether the last backup succeeded within two days, as far as is known for certain. */
    isRecent,
    /** Takes today's backup unless there is one. It never throws: what is wrong goes to the log. */
    async check(): Promise<void> {
      if (is_checking) return;
      is_checking = true;
      try {
        await keepTodaysBackup();
      } catch (error) {
        log_error(error);
      } finally {
        is_checking = false;
      }
      if (!isRecent()) {
        log_error(new Error('NO RECENT BACKUP: no backup of the last two days is known.'));
      }
    },
  };
}
