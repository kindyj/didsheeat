import type { Server } from 'node:http';

import type { Database } from './ports/index.ts';

interface ShutdownOptions {
  server: Server;
  database: Pick<Database, 'close'>;
  /** Called once, here, with what to call when the server is to stop. */
  onStop: (stop: () => void) => void;
  exit: (code: number) => void;
  /** How long requests in progress have to finish before their connections are cut. */
  limit_ms: number;
}

/**
 * When told to stop: takes no more connections, lets the requests in progress finish, closes the
 * database and asks to exit.
 */
export function shutDownWhenTold({
  server,
  database,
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
    const cut_off = setTimeout(() => server.closeAllConnections(), limit_ms);
    // Stops listening and closes idle connections now. Calls back once every connection has gone.
    server.close(() => {
      clearTimeout(cut_off);
      database.close();
      exit(0);
    });
  });
}
