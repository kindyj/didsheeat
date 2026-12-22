export type SqlValue = string | number | null;
export type Row = Record<string, unknown>;

/** Rows come back untyped: the query that asked for them parses them. */
export interface Database {
  get(sql: string, ...values: SqlValue[]): Row | undefined;
  all(sql: string, ...values: SqlValue[]): Row[];
  run(sql: string, ...values: SqlValue[]): { changed_rows: number };
  close(): void;
}
