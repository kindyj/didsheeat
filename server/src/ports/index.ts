import type { BackupStorage, SavedBackup } from './backup-storage.ts';
import type { Clock } from './clock.ts';
import type { Database, Row } from './database.ts';
import type { Google, GoogleKey } from './google.ts';
import type { Mail } from './mail.ts';

/** Everything the server reaches outside itself for. `index.ts` picks the real ones, a test its own. */
export interface Ports {
  database: Database;
  clock: Clock;
  mail: Mail;
  /** Absent while signing in with Google is not set up. */
  google?: Google | undefined;
}

export type { BackupStorage, Clock, Database, Google, GoogleKey, Mail, Row, SavedBackup };
