import type { BackupStorage } from '../ports/index.ts';
import { backupKeeper, type KeeperOptions } from './keep-backups.ts';
import { deleteLeftoverFolders } from './scratch-folder.ts';

const CHECK_EVERY_MS = 15 * 60 * 1000;
/**
 * The first check after a start can fail when one a little later succeeds. So while no backup is
 * known to be recent it is made again after each of these waits, before the 15 minutes are over.
 */
const AFTER_START_MS = [10, 30, 60, 120, 240].map((secs) => secs * 1000);

interface BackupsOptions extends Omit<KeeperOptions, 'storage'> {
  /** Absent while no place to keep backups is set up. */
  storage: BackupStorage | undefined;
}

export interface Backups {
  isRecent: () => boolean;
  /** Breaks off a backup under way and takes no more. Call it before the database is closed. */
  stop: () => Promise<void>;
  /** For the log. */
  description: string;
}

/** Checks on the backups now and every 15 minutes from here on, and sooner after a start if need be. */
export function startBackups({ storage, ...options }: BackupsOptions): Backups {
  try {
    deleteLeftoverFolders();
  } catch (error) {
    options.log_error(error);
  }
  if (storage === undefined) {
    return {
      isRecent: () => false,
      stop: () => Promise.resolve(),
      description: 'NO BACKUPS are taken: BACKUP_CONTAINER_URL is not set.',
    };
  }
  const { isRecent, check, stop } = backupKeeper({ storage, ...options });
  let is_stopped = false;
  let next_check: NodeJS.Timeout | undefined;
  async function checkAfterStart([wait_ms, ...later_ms]: number[]): Promise<void> {
    await check();
    if (is_stopped || wait_ms === undefined || isRecent()) return;
    next_check = setTimeout(() => void checkAfterStart(later_ms), wait_ms).unref();
  }
  void checkAfterStart(AFTER_START_MS);
  const timer = setInterval(check, CHECK_EVERY_MS).unref();
  return {
    isRecent,
    stop: () => {
      is_stopped = true;
      clearTimeout(next_check);
      clearInterval(timer);
      return stop();
    },
    description: 'The database is backed up once a day.',
  };
}

export { restoreBackup } from './restore-backup.ts';
