import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { fileMail } from './file-mail.ts';
import { fixedClock } from './fixed-clock.ts';

test('writes each message as its own file, creating the folder', async (t) => {
  const parent = await mkdtemp(join(tmpdir(), 'didsheeat-mail-'));
  t.after(() => rm(parent, { recursive: true }));
  const folder = join(parent, 'outbox-mail');
  const mail = fileMail(folder, fixedClock('2026-01-02T03:04:05.000Z'));

  await mail.send({ to: 'ada@example.test', subject: 'First', text: 'Hello\n' });
  await mail.send({ to: 'ada@example.test', subject: 'Second', text: 'Again\n' });

  const names = await readdir(folder);
  assert.equal(names.length, 2);
  for (const name of names) assert.match(name, /^2026-01-02T03-04-05-000Z-[0-9a-f-]{36}\.txt$/);
  const texts = await Promise.all(names.map((name) => readFile(join(folder, name), 'utf8')));
  assert.deepEqual(texts.sort(), [
    'To: ada@example.test\nSubject: First\n\nHello\n',
    'To: ada@example.test\nSubject: Second\n\nAgain\n',
  ]);
});
