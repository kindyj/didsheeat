export type SqlValue = string | number | null;
export type Row = Record<string, unknown>;

/** Rows come back untyped: the query that asked for them parses them. */
export interface Database {
  get(sql: string, ...values: SqlValue[]): Row | undefined;
  all(sql: string, ...values: SqlValue[]): Row[];
  run(sql: string, ...values: SqlValue[]): { changed_rows: number };
  /** Runs several statements, which take no values. For the schema. */
  exec(sql: string): void;
  /** Keeps every write in `work`, or none if it throws. `work` is synchronous: it may not wait. */
  transaction<T>(work: () => T): T;
  /**
   * Copies the whole database, as it is at one moment, into the file at `path`, replacing what a
   * database there held. Both can be in use meanwhile. Not for a database in memory.
   */
  copyTo(path: string): Promise<void>;
  close(): void;
}
