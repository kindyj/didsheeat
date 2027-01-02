import { join, resolve } from 'node:path';

import { afterAnswer } from './after-answer.ts';
import { createApp } from './app.ts';
import { startBackups } from './backups/index.ts';
import { migrate } from './migrations.ts';
import { azureBlobStorage } from './ports/azure-blob-storage.ts';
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
const {
  host,
  port,
  data_dir,
  database_path,
  web_dir,
  public_url,
  visitor_header,
  origin_check,
  google,
  backup_container,
} = settings;

const database = openSqliteDatabase(resolve(repository_root, database_path));
migrate(database);
const { mail, description } = chooseMail({
  ...settings,
  mail_folder: resolve(repository_root, data_dir, 'outbox-mail'),
  clock: systemClock,
});
console.log(description);

const backups = startBackups({
  database,
  clock: systemClock,
  storage:
    backup_container &&
    azureBlobStorage({ ...backup_container, clock: systemClock, log_error: console.error }),
  log_error: console.error,
});
console.log(backups.description);

const after_answer = afterAnswer(console.error);
const app = createApp({
  ports: { database, clock: systemClock, mail, google: google && googleHttp(google) },
  web_dir: resolve(repository_root, web_dir),
  public_url,
  visitor_header,
  origin_check,
  log_error: console.error,
  after_answer,
  isBackupRecent: backups.isRecent,
});

const server = app.listen(port, host, (error) => {
  if (error) throw error;
  console.log('Did She Eat is listening on', server.address());
});
shutDownWhenTold({
  server,
  database,
  after_answer,
  backups,
  log: console.log,
  log_error: console.error,
  onStop: (stop) => process.on('SIGTERM', stop),
  exit: (code) => process.exit(code),
  limit_ms: SHUTDOWN_LIMIT_MS,
});
