import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import type { Database } from './database.ts';

const IN_MEMORY = ':memory:';

/** Opens the database file, creating it and its folder. `:memory:` gives a test its own empty one. */
export function openSqliteDatabase(path: string): Database {
  if (path !== IN_MEMORY) mkdirSync(dirname(path), { recursive: true });
  const connection = new DatabaseSync(path);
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
    close: () => connection.close(),
  };
}
