/**
 * Run as its own process by a test: takes the write lock of the database named in its argument and
 * writes 1 to `numbers`. Once told to on its input, it holds on a little longer, then commits.
 */
import { openSqliteDatabase } from '../ports/sqlite-database.ts';

/** Long enough for the test's own write to have met the lock. */
const HOLD_MS = 500;

const database = openSqliteDatabase(process.argv[2] ?? '');
database.exec('BEGIN IMMEDIATE; INSERT INTO numbers VALUES (1);');
process.stdin.once('data', () => {
  setTimeout(() => {
    database.exec('COMMIT');
    database.close();
    process.stdin.destroy();
  }, HOLD_MS);
});
process.stdout.write('locked\n');
