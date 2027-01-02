import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';

import { afterAnswer } from '../after-answer.ts';
import { createApp } from '../app.ts';
import { migrate } from '../migrations.ts';
import type { OriginSettings } from '../origin-check.ts';
import { movableClock } from '../ports/fixed-clock.ts';
import type { Ports } from '../ports/index.ts';
import { memoryMail } from '../ports/memory-mail.ts';
import { openSqliteDatabase } from '../ports/sqlite-database.ts';
import { interruptibleDatabase } from './interruptible-database.ts';

export const TEST_NOW = '2026-01-02T03:04:05.000Z';
export const TEST_PUBLIC_URL = 'https://site.example.test';

interface Sending {
  token?: string;
  body?: unknown;
  headers?: Record<string, string>;
}

interface TestSettings {
  web_dir?: string;
  public_url?: string;
  visitor_header?: string;
  origin_check?: OriginSettings | undefined;
  isBackupRecent?: () => boolean;
}

export type TestServer = Awaited<ReturnType<typeof startTestServer>>;

/** The whole app on a free port of this machine, with an in-memory database and a clock a test moves. */
export async function startTestServer(ports: Partial<Ports> = {}, settings: TestSettings = {}) {
  const database = interruptibleDatabase(openSqliteDatabase(':memory:'));
  migrate(database);
  const clock = movableClock(TEST_NOW);
  const mail = memoryMail();
  const logged_errors: unknown[] = [];
  const log_error = (error: unknown) => {
    logged_errors.push(error);
  };
  const after_answer = afterAnswer(log_error);
  const app = createApp({
    ports: { database, clock, mail, ...ports },
    web_dir: join(import.meta.dirname, 'web-export'),
    public_url: TEST_PUBLIC_URL,
    log_error,
    after_answer,
    isBackupRecent: () => false,
    origin_check: undefined,
    ...settings,
  });
  // This machine only. Port 0 asks the system for a free one.
  const { server, port } = await listenWhereFetchReaches(() => app.listen(0, '127.0.0.1'));
  const request = (path: string, init?: RequestInit) => fetchFromThisMachine(port, path, init);

  return {
    database,
    clock,
    mail,
    logged_errors,
    after_answer,
    server,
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

export const fetchFromThisMachine = (port: number, path: string, init?: RequestInit) =>
  fetch(`http://127.0.0.1:${port}${path}`, init);

/**
 * The ports `fetch` refuses, by the standard, that a system may give out as free. Windows can give
 * any from 1024 up. https://fetch.spec.whatwg.org/#port-blocking
 */
export const PORTS_FETCH_REFUSES = [
  1719, 1720, 1723, 2049, 3659, 4045, 4190, 5060, 5061, 6000, 6566, 6665, 6666, 6667, 6668, 6669,
  6679, 6697, 10080,
];

/** Listens again for as long as the port it is given is one `fetch` refuses. */
export async function listenWhereFetchReaches(
  listen: () => Server,
): Promise<{ server: Server; port: number }> {
  const server = listen();
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const { port } = server.address() as AddressInfo;
  if (!PORTS_FETCH_REFUSES.includes(port)) return { server, port };
  try {
    return await listenWhereFetchReaches(listen);
  } finally {
    // Held until now, so that the system could not give the same port again.
    server.close();
  }
}
