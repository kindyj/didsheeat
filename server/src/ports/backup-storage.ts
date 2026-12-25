/** Where backups are kept, away from the server's disk. A saved one is never changed. */
export interface BackupStorage {
  /** When the backup with this name was saved, or nothing when there is none. */
  savedAt(name: string): Promise<Date | undefined>;
  /** Saves the file under a name no backup has yet. It is kept whole or not at all. */
  upload(name: string, file_path: string): Promise<void>;
  /** Writes the backup to a new file. */
  download(name: string, file_path: string): Promise<void>;
}
