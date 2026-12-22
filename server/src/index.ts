import { join, resolve } from 'node:path';

import { createApp } from './app.ts';
import { openSqliteDatabase } from './ports/sqlite-database.ts';
import { systemClock } from './ports/system-clock.ts';
import { unconfiguredMail } from './ports/unconfigured-mail.ts';
import { parseSettings } from './settings.ts';

const repository_root = join(import.meta.dirname, '..', '..');
const { host, port, database_path } = parseSettings(process.env);

const app = createApp({
  ports: {
    database: openSqliteDatabase(resolve(repository_root, database_path)),
    clock: systemClock,
    mail: unconfiguredMail,
  },
  web_dir: join(repository_root, 'client', 'dist'),
  log_error: console.error,
});

const server = app.listen(port, host, (error) => {
  if (error) throw error;
  console.log('Did She Eat is listening on', server.address());
});
