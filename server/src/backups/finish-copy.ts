import { parentPort, Worker, workerData } from 'node:worker_threads';

import { z } from 'zod';

import { MIGRATIONS } from '../migrations.ts';
import { openSqliteDatabase } from '../ports/sqlite-database.ts';
import { checkUsable } from './check-database.ts';

const taskSchema = z.object({ unfinished_copy_path: z.string() });

/**
 * Writes the copy again with only the rows there are, and throws unless this server could run on
 * it. In a thread of its own, which is this same file, so that the server goes on answering.
 */
export async function finishCopy(unfinished_copy_path: string, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted();
  const worker = new Worker(new URL(import.meta.url), { workerData: { unfinished_copy_path } });
  const ended = Promise.withResolvers<void>();
  worker.once('error', ended.reject);
  worker.once('exit', (code) => {
    if (code === 0) ended.resolve();
    else ended.reject(new Error('The check of the copy was cut off.'));
  });
  const cutOff = () => void worker.terminate();
  signal.addEventListener('abort', cutOff, { once: true });
  try {
    await ended.promise;
    // One cut off before it began ends as if all were well.
    signal.throwIfAborted();
  } finally {
    signal.removeEventListener('abort', cutOff);
  }
}

const task = taskSchema.safeParse(workerData);
if (parentPort && task.success) {
  const copy = openSqliteDatabase(task.data.unfinished_copy_path);
  try {
    // It is a spare, so nothing waits for the disk.
    copy.exec('PRAGMA synchronous = OFF; VACUUM;');
    checkUsable(copy, { migrations: MIGRATIONS, openDatabase: openSqliteDatabase });
  } finally {
    copy.close();
  }
}
