import type { BackupStorage } from '../ports/index.ts';
import { backupKeeper, type KeeperOptions } from './keep-backups.ts';
import { deleteLeftoverFolders } from './scratch-folder.ts';

const CHECK_EVERY_MS = 15 * 60 * 1000;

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

/** Checks on the backups now and every 15 minutes from here on. */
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
  void check();
  const timer = setInterval(check, CHECK_EVERY_MS).unref();
  return {
    isRecent,
    stop: () => {
      clearInterval(timer);
      return stop();
    },
    description: 'The database is backed up once a day.',
  };
}

export { restoreBackup } from './restore-backup.ts';
