import { join } from 'node:path';

import type { BackupStorage, Database } from '../ports/index.ts';
import { checkIntegrity } from './check-database.ts';
import { inScratchFolder } from './scratch-folder.ts';

interface BackupOptions {
  database: Database;
  storage: BackupStorage;
  openDatabase: (path: string) => Database;
}

/** Saves a copy of the whole database as it is at one moment, checked before it is sent. */
export function takeBackup(
  name: string,
  { database, storage, openDatabase }: BackupOptions,
): Promise<void> {
  return inScratchFolder(async (folder) => {
    const copy_path = join(folder, 'copy.db');
    await database.copyTo(copy_path);

    const copy = openDatabase(copy_path);
    try {
      // Writes the copy again with only the rows there are. It is a spare, so nothing waits for the disk.
      copy.exec('PRAGMA synchronous = OFF; VACUUM;');
      checkIntegrity(copy);
    } finally {
      copy.close();
    }
    await storage.upload(name, copy_path);
  });
}
