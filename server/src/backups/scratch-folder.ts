import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { deleteFoldersOfEndedProcesses } from '../leftover-folders.ts';

/** The folders made here, with the number of the process that made each. */
const SCRATCH_FOLDER = /^didsheeat-(?:backup|restore)-(\d+)-[A-Za-z0-9]{6}$/;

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
 * Deletes what a backup or a restore that was cut off left behind. Call it before this process makes
 * a folder: one with its number is then from an earlier process that had the same one.
 */
export function deleteLeftoverFolders(): void {
  deleteFoldersOfEndedProcesses(tmpdir(), SCRATCH_FOLDER);
}
