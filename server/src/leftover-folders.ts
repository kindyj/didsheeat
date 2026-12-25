import { readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Deletes the folders in `parent` that a process made and left behind. `form` matches the whole name
 * of one, and its first group is the number of that process. This process has made none yet.
 */
export function deleteFoldersOfEndedProcesses(parent: string, form: RegExp): void {
  for (const entry of readdirSync(parent, { withFileTypes: true })) {
    const process_id = Number(form.exec(entry.name)?.[1] ?? Number.NaN);
    if (Number.isNaN(process_id) || !entry.isDirectory()) continue;
    if (process_id !== process.pid && isRunning(process_id)) continue;
    rmSync(join(parent, entry.name), { recursive: true, force: true, maxRetries: 5 });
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
