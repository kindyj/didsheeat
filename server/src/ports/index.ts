import type { Clock } from './clock.ts';
import type { Database, Row } from './database.ts';
import type { Mail } from './mail.ts';

/** Everything the server reaches outside itself for. `index.ts` picks the real ones, a test its own. */
export interface Ports {
  database: Database;
  clock: Clock;
  mail: Mail;
}

export type { Clock, Database, Mail, Row };
