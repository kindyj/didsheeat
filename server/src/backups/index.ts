import type { BackupStorage } from '../ports/index.ts';
import { backupKeeper, type KeeperOptions } from './keep-backups.ts';

/** Often enough that a failed backup is soon tried again. */
const CHECK_EVERY_MS = 15 * 60 * 1000;

interface BackupsOptions extends Omit<KeeperOptions, 'storage'> {
  /** Absent while no place to keep backups is set up. */
  storage: BackupStorage | undefined;
}

/** Checks on the backups now and every 15 minutes from here on. `description` is for the log. */
export function startBackups({ storage, ...options }: BackupsOptions): {
  isRecent: () => boolean;
  description: string;
} {
  if (storage === undefined) {
    return {
      isRecent: () => false,
      description: 'NO BACKUPS are taken: BACKUP_CONTAINER_URL is not set.',
    };
  }
  const { isRecent, check } = backupKeeper({ storage, ...options });
  void check();
  setInterval(check, CHECK_EVERY_MS).unref();
  return { isRecent, description: 'The database is backed up once a day.' };
}

export { restoreBackup } from './restore-backup.ts';
