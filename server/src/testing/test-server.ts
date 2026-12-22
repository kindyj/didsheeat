import type { AddressInfo } from 'node:net';
import { join } from 'node:path';

import { createApp } from '../app.ts';
import { fixedClock } from '../ports/fixed-clock.ts';
import type { Ports } from '../ports/index.ts';
import { memoryMail } from '../ports/memory-mail.ts';
import { openSqliteDatabase } from '../ports/sqlite-database.ts';

export const TEST_NOW = '2026-01-02T03:04:05.000Z';

/** The whole app on a free port of this machine, with an in-memory database and a fixed clock. */
export async function startTestServer(ports: Partial<Ports> = {}) {
  const database = openSqliteDatabase(':memory:');
  const logged_errors: unknown[] = [];
  const app = createApp({
    ports: { database, clock: fixedClock(TEST_NOW), mail: memoryMail(), ...ports },
    web_dir: join(import.meta.dirname, 'web-export'),
    log_error: (error) => logged_errors.push(error),
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const { port } = server.address() as AddressInfo;

  return {
    logged_errors,
    request: (path: string, init?: RequestInit) => fetch(`http://127.0.0.1:${port}${path}`, init),
    async stop() {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      database.close();
    },
  };
}
