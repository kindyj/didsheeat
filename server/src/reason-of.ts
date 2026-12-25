/** What cannot be seen, or would change how a terminal shows the rest. */
const UNPRINTABLE = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu;

export const printable = (text: string): string => text.replaceAll(UNPRINTABLE, ' ');

/** The message of an error. One of SQLite's may quote what a file holds, so it is made printable. */
export function reasonOf(error: unknown): string {
  if (!(error instanceof Error)) return printable(String(error));
  const is_of_sqlite = 'code' in error && error.code === 'ERR_SQLITE_ERROR';
  return is_of_sqlite ? printable(error.message) : error.message;
}
