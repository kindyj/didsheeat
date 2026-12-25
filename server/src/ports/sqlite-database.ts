import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { backup, DatabaseSync } from 'node:sqlite';

import type { Database } from './database.ts';

const IN_MEMORY = ':memory:';
/** How long a statement waits for another process to finish writing, before it fails. */
const BUSY_TIMEOUT_MS = 5000;

/** Opens the database file, creating it and its folder. `:memory:` gives a test its own empty one. */
export function openSqliteDatabase(path: string): Database {
  if (path !== IN_MEMORY) mkdirSync(dirname(path), { recursive: true });
  const connection = new DatabaseSync(path);
  connection.exec(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`);
  connection.exec('PRAGMA foreign_keys = ON');

  return {
    get: (sql, ...values) => connection.prepare(sql).get(...values),
    all: (sql, ...values) => connection.prepare(sql).all(...values),
    run: (sql, ...values) => ({
      changed_rows: Number(connection.prepare(sql).run(...values).changes),
    }),
    exec: (sql) => connection.exec(sql),
    transaction(work) {
      connection.exec('BEGIN IMMEDIATE');
      try {
        const returned = work();
        if (returned instanceof Promise) throw new Error('A transaction must be synchronous.');
        connection.exec('COMMIT');
        return returned;
      } catch (error) {
        connection.exec('ROLLBACK');
        throw error;
      }
    },
    /**
     * SQLite's backup API, from a connection of its own, because a step fails while the connection it
     * copies from is writing. In one step (-1), because a write between two starts the copy again.
     * https://sqlite.org/c3ref/backup_finish.html
     */
    async copyTo(copy_path) {
      const source = new DatabaseSync(path, { readOnly: true });
      try {
        source.exec(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`);
        await backup(source, copy_path, { rate: -1 });
      } finally {
        source.close();
      }
    },
    close: () => connection.close(),
  };
}
