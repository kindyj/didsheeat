import type { Server } from 'node:http';

import type { AfterAnswer } from './after-answer.ts';
import type { Backups } from './backups/index.ts';
import type { Database } from './ports/index.ts';

interface ShutdownOptions {
  server: Server;
  database: Pick<Database, 'close'>;
  /** What requests have started and not waited for. */
  after_answer: Pick<AfterAnswer, 'finished' | 'unfinished_count'>;
  backups: Pick<Backups, 'stop'>;
  log: (line: string) => void;
  log_error: (error: unknown) => void;
  /** Called once, here, with what to call when the server is to stop. */
  onStop: (stop: () => void) => void;
  exit: (code: number) => void;
  /** How long requests in progress, and the work they started, have to finish before being cut off. */
  limit_ms: number;
}

/**
 * When told to stop: takes no more connections, lets the requests in progress and the work they
 * started finish, breaks off a backup under way, closes the database and asks to exit.
 */
export function shutDownWhenTold({
  server,
  database,
  after_answer,
  backups,
  log,
  log_error,
  onStop,
  exit,
  limit_ms,
}: ShutdownOptions): void {
  let is_stopping = false;

  // A connection that stays open after its answer would hold up the close.
  server.on('request', (_request, response) => {
    response.once('finish', () => {
      if (is_stopping) server.closeIdleConnections();
    });
  });

  onStop(() => {
    if (is_stopping) return;
    is_stopping = true;
    log('Told to stop: taking no more connections.');
    // Now, because it reads the database, which cannot be closed before it has stopped.
    const backups_stopped = backups.stop();
    const time_is_up = Promise.withResolvers<void>();
    let have_connections_gone = false;
    let has_cut_connections = false;
    const cut_off = setTimeout(() => {
      has_cut_connections = !have_connections_gone;
      server.closeAllConnections();
      time_is_up.resolve();
    }, limit_ms);
    // Stops listening and closes idle connections now. Calls back once every connection has gone.
    server.close(async () => {
      have_connections_gone = true;
      await Promise.race([
        Promise.all([after_answer.finished(), backups_stopped]),
        time_is_up.promise,
      ]);
      clearTimeout(cut_off);
      const left = after_answer.unfinished_count();
      if (left > 0) {
        log_error(
          new Error(`Stopped before the work started after an answer had finished: ${left} left.`),
        );
      }
      database.close();
      log(
        has_cut_connections
          ? 'Shut down: the time limit cut connections off.'
          : 'Shut down: the time limit cut no connections off.',
      );
      exit(0);
    });
  });
}
