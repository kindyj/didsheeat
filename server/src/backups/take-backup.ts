import { join } from 'node:path';

import type { BackupStorage, Database } from '../ports/index.ts';
import { finishCopy } from './finish-copy.ts';
import { inScratchFolder } from './scratch-folder.ts';

interface BackupOptions {
  database: Database;
  storage: BackupStorage;
  /** Stops the backup, which then leaves nothing behind. */
  signal: AbortSignal;
}

/** Saves a copy of the whole database as it is at one moment, checked before it is sent. */
export function takeBackup(
  name: string,
  { database, storage, signal }: BackupOptions,
): Promise<void> {
  return inScratchFolder('backup', async (folder) => {
    const copy_path = join(folder, 'copy.db');
    await database.copyTo(copy_path, signal);
    await finishCopy(copy_path, signal);
    await storage.upload(name, copy_path, signal);
  });
}
