import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { Clock } from './clock.ts';
import type { Mail } from './mail.ts';

/** Stands in for a mail provider: writes each message as a file, readable by the server's user only. */
export function fileMail(folder: string, clock: Clock): Mail {
  return {
    async send({ to, subject, text }) {
      await mkdir(folder, { recursive: true, mode: 0o700 });
      const written_at = clock.now().toISOString().replaceAll(/[:.]/g, '-');
      await writeFile(
        join(folder, `${written_at}-${randomUUID()}.txt`),
        `To: ${to}\nSubject: ${subject}\n\n${text}`,
        { mode: 0o600 },
      );
    },
  };
}
