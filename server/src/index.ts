import { join, resolve } from 'node:path';

import { createApp } from './app.ts';
import { migrate } from './migrations.ts';
import { fileMail } from './ports/file-mail.ts';
import { openSqliteDatabase } from './ports/sqlite-database.ts';
import { systemClock } from './ports/system-clock.ts';
import { parseSettings } from './settings.ts';

const repository_root = join(import.meta.dirname, '..', '..');
const { host, port, data_dir, database_path, public_url, visitor_header } = parseSettings(
  process.env,
);

const database = openSqliteDatabase(resolve(repository_root, database_path));
migrate(database);
const mail_folder = resolve(repository_root, data_dir, 'outbox-mail');
console.log('No mail provider is configured. Messages are written to outbox-mail/ in DATA_DIR.');

const app = createApp({
  ports: { database, clock: systemClock, mail: fileMail(mail_folder, systemClock) },
  web_dir: join(repository_root, 'client', 'dist'),
  public_url,
  visitor_header,
  log_error: console.error,
});

const server = app.listen(port, host, (error) => {
  if (error) throw error;
  console.log('Did She Eat is listening on', server.address());
});
