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

/** There is one for each UTC day, named after it. */
const BACKUP_NAME = /^\d{4}-\d{2}-\d{2}\.db$/;

/**
 * Keeps one backup for each UTC day. What it knows of the last one it asks the storage at every
 * check, so a restart forgets nothing, and a storage that cannot be read counts as no backup.
 */
export function backupKeeper({ clock, storage, log_error, ...source }: KeeperOptions) {
  let last_backup_at_ms: number | undefined;
  let is_checking = false;

  const isRecent = () =>
    last_backup_at_ms !== undefined && clock.now().getTime() - last_backup_at_ms <= RECENT_MS;

  /** Asks the storage what there is, and says whether that includes a backup with this name. */
  async function lookFor(todays_name: string): Promise<boolean> {
    try {
      const backups = (await storage.list()).filter(({ name }) => BACKUP_NAME.test(name));
      const times_ms = backups.map(({ saved_at }) => saved_at.getTime());
      last_backup_at_ms = times_ms.length > 0 ? Math.max(...times_ms) : undefined;
      return backups.some(({ name }) => name === todays_name);
    } catch (error) {
      last_backup_at_ms = undefined;
      throw error;
    }
  }

  async function keepTodaysBackup() {
    const now_ms = clock.now().getTime();
    const todays_name = `${new Date(now_ms).toISOString().slice(0, 10)}.db`;
    if (await lookFor(todays_name)) return;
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
