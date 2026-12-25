import { existsSync } from 'node:fs';
import { copyFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { Database } from '../ports/index.ts';
import { COMPANIONS } from './swap-files.ts';

interface CountOptions {
  /** An empty place for a copy, as opening a file with a journal beside it changes both. */
  folder: string;
  openDatabase: (path: string) => Database;
}

/** How many sessions a database has, 0 without the table. Throws when the file cannot be read. */
export async function countSessions(
  path: string,
  { folder, openDatabase }: CountOptions,
): Promise<number> {
  const copy_path = join(folder, 'sessions.db');
  for (const ending of COMPANIONS.filter((name) => existsSync(path + name))) {
    await copyFile(path + ending, copy_path + ending);
  }
  const copy = openDatabase(copy_path);
  try {
    const has_table = copy.get(
      "SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'sessions'",
    );
    if (!has_table) return 0;
    return Number(copy.get('SELECT count(*) AS row_count FROM sessions')?.row_count);
  } finally {
    copy.close();
  }
}
