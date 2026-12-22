import type { AddressInfo } from 'node:net';
import { join } from 'node:path';

import { createApp } from '../app.ts';
import { migrate } from '../migrations.ts';
import { movableClock } from '../ports/fixed-clock.ts';
import type { Ports } from '../ports/index.ts';
import { memoryMail } from '../ports/memory-mail.ts';
import { openSqliteDatabase } from '../ports/sqlite-database.ts';

export const TEST_NOW = '2026-01-02T03:04:05.000Z';
export const TEST_PUBLIC_URL = 'https://site.example.test';

interface Sending {
  token?: string;
  body?: unknown;
  headers?: Record<string, string>;
}

export type TestServer = Awaited<ReturnType<typeof startTestServer>>;

/** The whole app on a free port of this machine, with an in-memory database and a clock a test moves. */
export async function startTestServer(
  ports: Partial<Ports> = {},
  settings: { visitor_header?: string } = {},
) {
  const database = openSqliteDatabase(':memory:');
  migrate(database);
  const clock = movableClock(TEST_NOW);
  const mail = memoryMail();
  const logged_errors: unknown[] = [];
  const app = createApp({
    ports: { database, clock, mail, ...ports },
    web_dir: join(import.meta.dirname, 'web-export'),
    public_url: TEST_PUBLIC_URL,
    log_error: (error) => logged_errors.push(error),
    ...settings,
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const { port } = server.address() as AddressInfo;
  const request = (path: string, init?: RequestInit) =>
    fetch(`http://127.0.0.1:${port}${path}`, init);

  return {
    database,
    clock,
    mail,
    logged_errors,
    request,
    /** Sends JSON to a path below `/api`, signed in when given a token. */
    api: (method: string, path: string, { token, body, headers }: Sending = {}) =>
      request(`/api${path}`, {
        method,
        headers: {
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
          ...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
          ...headers,
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
    async stop() {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      database.close();
    },
  };
}
