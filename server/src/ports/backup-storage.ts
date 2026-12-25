export interface SavedBackup {
  name: string;
  saved_at: Date;
}

/**
 * Where backups are kept, away from the server's disk. The server can add one and see which there
 * are. It cannot read one back, change it or delete it.
 */
export interface BackupStorage {
  list(): Promise<SavedBackup[]>;
  /** Saves the file under a name no backup has yet. It is kept whole or not at all. */
  upload(name: string, file_path: string): Promise<void>;
}
