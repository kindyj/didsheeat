import { stat, writeFile } from 'node:fs/promises';

/**
 * Makes the file that keeps a second restore into the same database from running, and returns its
 * path. Delete it at the end. A restore that is cut off leaves it, and then the owner has to.
 */
export async function takeLock(database_path: string): Promise<string> {
  const lock_path = `${database_path}.restore-lock`;
  try {
    await writeFile(lock_path, '', { flag: 'wx' });
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST')) throw error;
    const { mtime } = await stat(lock_path);
    throw new Error(
      [
        `Another restore began at ${mtime.toISOString()} and has not ended. Nothing was changed.`,
        'Make sure that it is not running any more. Then delete this file and run the command again:',
        `  ${lock_path}`,
      ].join('\n'),
      { cause: error },
    );
  }
  return lock_path;
}
