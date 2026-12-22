import type { Database } from '../ports/index.ts';

/** A database in which a test makes something happen at one statement, such as a failure. */
export function interruptibleDatabase(database: Database) {
  let interruption: { statement: RegExp; act: () => void } | undefined;

  function interruptAt(sql: string) {
    if (!interruption?.statement.test(sql)) return;
    const { act } = interruption;
    interruption = undefined;
    act();
  }

  return {
    ...database,
    /** Calls `act` once, just after the next matching `get` or just before the next matching `run`. */
    interrupt(statement: RegExp, act: () => void) {
      interruption = { statement, act };
    },
    get(...query: Parameters<Database['get']>) {
      const row = database.get(...query);
      interruptAt(query[0]);
      return row;
    },
    run(...query: Parameters<Database['run']>) {
      interruptAt(query[0]);
      return database.run(...query);
    },
  };
}
