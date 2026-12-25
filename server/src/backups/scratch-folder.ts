import { readdirSync, rmSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** A folder for a backup carries the number of the process that made it. */
const BACKUP_FOLDER = /^didsheeat-backup-(\d+)-/;

/** Gives `work` an empty folder on this machine's own disk, and deletes it however `work` ends. */
export async function inScratchFolder<T>(
  purpose: 'backup' | 'restore',
  work: (folder: string) => Promise<T>,
): Promise<T> {
  const folder = await mkdtemp(join(tmpdir(), `didsheeat-${purpose}-${process.pid}-`));
  try {
    return await work(folder);
  } finally {
    await rm(folder, { recursive: true, force: true, maxRetries: 5 });
  }
}

/**
 * Deletes what a server that was cut off left behind. Call it before this process takes a backup: a
 * folder with its number is then from an earlier process that had the same one.
 */
export function deleteLeftoverFolders(): void {
  for (const name of readdirSync(tmpdir())) {
    const process_id = Number(BACKUP_FOLDER.exec(name)?.[1] ?? Number.NaN);
    if (Number.isNaN(process_id)) continue;
    if (process_id !== process.pid && isRunning(process_id)) continue;
    rmSync(join(tmpdir(), name), { recursive: true, force: true, maxRetries: 5 });
  }
}

function isRunning(process_id: number): boolean {
  try {
    process.kill(process_id, 0);
    return true;
  } catch (error) {
    // Another user's process, which may not be signalled.
    return error instanceof Error && 'code' in error && error.code === 'EPERM';
  }
}
