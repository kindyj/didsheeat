import { join, resolve } from 'node:path';

import { afterAnswer } from './after-answer.ts';
import { createApp } from './app.ts';
import { migrate } from './migrations.ts';
import { chooseMail } from './ports/choose-mail.ts';
import { googleHttp } from './ports/google-http.ts';
import { openSqliteDatabase } from './ports/sqlite-database.ts';
import { systemClock } from './ports/system-clock.ts';
import { parseSettings } from './settings.ts';
import { shutDownWhenTold } from './shutdown.ts';

/** How long requests in progress, and the work they started, have to finish once the server is told to stop. */
const SHUTDOWN_LIMIT_MS = 4000;

const repository_root = join(import.meta.dirname, '..', '..');
const settings = parseSettings(process.env);
const { host, port, data_dir, database_path, public_url, visitor_header, google } = settings;

const database = openSqliteDatabase(resolve(repository_root, database_path));
migrate(database);
const { mail, description } = chooseMail({
  ...settings,
  mail_folder: resolve(repository_root, data_dir, 'outbox-mail'),
  clock: systemClock,
});
console.log(description);

const after_answer = afterAnswer(console.error);
const app = createApp({
  ports: { database, clock: systemClock, mail, google: google && googleHttp(google) },
  web_dir: join(repository_root, 'client', 'dist'),
  public_url,
  visitor_header,
  log_error: console.error,
  after_answer,
});

const server = app.listen(port, host, (error) => {
  if (error) throw error;
  console.log('Did She Eat is listening on', server.address());
});
shutDownWhenTold({
  server,
  database,
  after_answer,
  log_error: console.error,
  onStop: (stop) => process.on('SIGTERM', stop),
  exit: (code) => process.exit(code),
  limit_ms: SHUTDOWN_LIMIT_MS,
});
