import { z } from 'zod';

import type { Database } from '../ports/index.ts';

const integrityRowSchema = z.object({ integrity_check: z.string() });
const versionRowSchema = z.object({ user_version: z.int() });
const countRowSchema = z.object({ row_count: z.int() });

/** Reads every page of the file, and throws when SQLite finds a fault in it. */
export function checkIntegrity(database: Database): void {
  const { integrity_check } = integrityRowSchema.parse(database.get('PRAGMA integrity_check'));
  if (integrity_check !== 'ok') throw new Error('The database file is damaged.');
}

/** Throws unless this server can run on the database: whole, and of a schema it knows. */
export function checkUsable(database: Database, newest_version: number): void {
  checkIntegrity(database);
  const { user_version } = versionRowSchema.parse(database.get('PRAGMA user_version'));
  if (user_version < 1) throw new Error('The file is not a database of this server.');
  if (user_version > newest_version) {
    throw new Error(
      `The database has had ${user_version} migrations and this server knows ${newest_version}. ` +
        'Restore it with the version of the server that made it, or a later one.',
    );
  }
  if (database.get('PRAGMA foreign_key_check')) {
    throw new Error('The database has rows that refer to nothing.');
  }
}

/** How many rows each table has, by the table's name. */
export function countRows(database: Database): Record<string, number> {
  const tables = database.all(
    "SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
  );
  return Object.fromEntries(
    tables.map(({ name }) => {
      const row = database.get(`SELECT COUNT(*) AS row_count FROM "${String(name)}"`);
      return [String(name), countRowSchema.parse(row).row_count];
    }),
  );
}
