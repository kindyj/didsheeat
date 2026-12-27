import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { backup, DatabaseSync } from 'node:sqlite';

import type { Database } from './database.ts';

const IN_MEMORY = ':memory:';
/** How long a statement waits for another process to finish writing, before it fails. */
const BUSY_TIMEOUT_MS = 5000;
/** How often a copy may find a write under way as it starts. */
const MOST_COPY_TRIES = 1000;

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
        try {
          // SQLite undoes some failed transactions itself, and then there is none left to end.
          if (connection.isTransaction) connection.exec('ROLLBACK');
        } catch (rollback_error) {
          throw new AggregateError(
            [error, rollback_error],
            'A transaction failed, and so did undoing it.',
            { cause: rollback_error },
          );
        }
        throw error;
      }
    },
    /**
     * SQLite's backup API, from this connection. It copies 100 pages at a time on another thread. A
     * write between two steps goes into the copy too, where one by another connection would start
     * the copy again: https://sqlite.org/c3ref/backup_finish.html
     */
    async copyTo(copy_path, signal) {
      const progress = () => signal?.throwIfAborted();
      for (let tries = 1; ; tries += 1) {
        progress();
        try {
          await backup(connection, copy_path, { progress });
          return;
        } catch (error) {
          if (!isWritingAtFirstStep(error) || tries === MOST_COPY_TRIES) throw error;
          await new Promise(setImmediate);
        }
      }
    },
    close: () => connection.close(),
  };
}

/**
 * SQLite answers a step with "busy", to be tried again, while the connection is in a transaction.
 * Node does try again, but at the first step it throws, with SQLite's code for "no error" (0).
 */
function isWritingAtFirstStep(error: unknown): boolean {
  return error instanceof Error && 'errcode' in error && error.errcode === 0;
}
