import type { Database } from '../ports/index.ts';

/** The tables that hold nothing of a household's. A sign-up is a stranger until it is confirmed. */
const TABLES_OUTSIDE_HOUSEHOLDS = ['sign_ups'];

interface Reference {
  to: string;
  on_delete: string;
  is_required: boolean;
}

export function householdTables(database: Database): string[] {
  return database
    .all("SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
    .map(({ name }) => String(name))
    .filter((name) => !TABLES_OUTSIDE_HOUSEHOLDS.includes(name));
}

/**
 * The tables whose rows would outlive their household or keep it from being deleted. A table passes
 * when a required column cascades from a table that passes, and no other reference blocks a delete.
 */
export function tablesNotDeletedWithHousehold(database: Database): string[] {
  const deleted = new Set(['households']);
  let waiting = householdTables(database).filter((table) => table !== 'households');

  for (;;) {
    const reached = waiting.filter((table) => {
      const references = referencesOf(database, table);
      return (
        references.every(
          ({ on_delete, is_required }) =>
            on_delete === 'CASCADE' || (on_delete === 'SET NULL' && !is_required),
        ) &&
        references.some(
          ({ to, on_delete, is_required }) =>
            on_delete === 'CASCADE' && is_required && deleted.has(to),
        )
      );
    });
    if (reached.length === 0) return waiting;
    for (const table of reached) deleted.add(table);
    waiting = waiting.filter((table) => !deleted.has(table));
  }
}

/** The households that do not have exactly one owner among their caregivers. There may be none. */
export function householdsWithoutOneOwner(database: Database): string[] {
  return database
    .all(
      `SELECT id FROM households WHERE 1 <>
         (SELECT COUNT(*) FROM caregivers WHERE household_id = households.id AND is_owner = 1)`,
    )
    .map(({ id }) => String(id));
}

function referencesOf(database: Database, table: string): Reference[] {
  const required_columns = database
    .all('SELECT name FROM pragma_table_info(?) WHERE "notnull" = 1', table)
    .map(({ name }) => name);
  return database
    .all('SELECT "from", "table", on_delete FROM pragma_foreign_key_list(?)', table)
    .map((row) => ({
      to: String(row.table),
      on_delete: String(row.on_delete),
      is_required: required_columns.includes(row.from),
    }));
}
