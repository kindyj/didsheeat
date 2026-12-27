/**
 * Run as its own process by a test: takes the write lock of the database named in its argument and
 * writes 1 to `numbers`. Once told to on its input, it holds on a little longer, then commits and
 * prints the time at which it let go.
 */
import { openSqliteDatabase } from '../ports/sqlite-database.ts';
import { systemClock } from '../ports/system-clock.ts';

/** Long enough for the test to start its own write. The test fails if it was not. */
const HOLD_MS = 500;

const database = openSqliteDatabase(process.argv[2] ?? '');
database.exec('BEGIN IMMEDIATE; INSERT INTO numbers VALUES (1);');
process.stdin.once('data', () => {
  setTimeout(() => {
    // Read before the commit, so the time printed is never later than the release.
    const released_at_ms = systemClock.now().getTime();
    database.exec('COMMIT');
    database.close();
    process.stdin.destroy();
    process.stdout.write(`${released_at_ms}\n`);
  }, HOLD_MS);
});
process.stdout.write('locked\n');
