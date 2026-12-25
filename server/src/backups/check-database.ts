import { z } from 'zod';

import { migrate } from '../migrations.ts';
import type { Database } from '../ports/index.ts';

const integrityRowSchema = z.object({ integrity_check: z.string() });
const versionRowSchema = z.object({ user_version: z.int() });
const countRowSchema = z.object({ row_count: z.int() });

/** What a server knows of its own schema. */
export interface KnownSchema {
  migrations: string[];
  openDatabase: (path: string) => Database;
}

interface SchemaTables {
  tables: string[];
  /** Those that keep the hash of a token: a session, or a link that was mailed. */
  token_tables: string[];
}

/**
 * Throws unless this server can run on the database: whole, and with exactly the schema that its
 * migrations make. Returns the names of the tables, taken from the migrations.
 */
export function checkUsable(database: Database, known: KnownSchema): SchemaTables {
  const newest_version = known.migrations.length;
  const { user_version } = versionRowSchema.parse(database.get('PRAGMA user_version'));
  if (user_version < 1) throw new Error('The file is not a database of this server.');
  if (user_version > newest_version) {
    throw new Error(
      `The database has had ${user_version} migrations and this server knows ${newest_version}. ` +
        'Use the version of the server that made it, or a later one.',
    );
  }

  const example = known.openDatabase(':memory:');
  try {
    migrate(example, known.migrations.slice(0, user_version));
    // First, so that nothing a different schema defines is run.
    if (schemaOf(database).join('\n') !== schemaOf(example).join('\n')) {
      throw new Error('The database does not have the schema of this server.');
    }
    // Reads every page of the file.
    const { integrity_check } = integrityRowSchema.parse(database.get('PRAGMA integrity_check'));
    if (integrity_check !== 'ok') throw new Error('The database file is damaged.');
    if (database.get('PRAGMA foreign_key_check')) {
      throw new Error('The database has rows that refer to nothing.');
    }
    return { tables: tablesIn(example), token_tables: tablesIn(example, 'token_hash') };
  } finally {
    example.close();
  }
}

/** How many rows each of these tables has, by the table's name. */
export function countRows(database: Database, tables: string[]): Record<string, number> {
  return Object.fromEntries(
    tables.map((name) => {
      const row = database.get(`SELECT COUNT(*) AS row_count FROM ${quoted(name)}`);
      return [name, countRowSchema.parse(row).row_count];
    }),
  );
}

/** A name as SQL reads it, whatever is in it. */
export function quoted(name: string): string {
  return `"${name.replaceAll('"', '""')}"`;
}

/** Every row that defines something, as SQLite keeps it, those it makes for itself included. */
function schemaOf(database: Database): string[] {
  return database
    .all('SELECT type, name, tbl_name, sql FROM sqlite_schema')
    .map(({ type, name, tbl_name, sql }) => JSON.stringify([type, name, tbl_name, sql]))
    .toSorted();
}

/** The tables, or only those with this column. */
function tablesIn(database: Database, column?: string): string[] {
  return database
    .all(
      `SELECT name FROM sqlite_schema AS tables
       WHERE type = 'table' AND name NOT GLOB 'sqlite_*' AND (? IS NULL OR EXISTS (
         SELECT 1 FROM pragma_table_info(tables.name) AS columns WHERE columns.name = ?
       )) ORDER BY name`,
      column ?? null,
      column ?? null,
    )
    .map(({ name }) => String(name));
}
