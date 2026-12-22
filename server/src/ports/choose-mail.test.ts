import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { parseSettings } from '../settings.ts';
import { chooseMail } from './choose-mail.ts';
import { fixedClock } from './fixed-clock.ts';

const MESSAGE = { to: 'ada@example.com', subject: 'Hello', text: 'Hello\n' };

for (const { environment, requests, files } of [
  { environment: {}, requests: 0, files: 1 },
  { environment: { RESEND_API_KEY: 're_not_a_key' }, requests: 1, files: 0 },
]) {
  const mailer = requests ? 'Resend' : 'files';
  test(`mail goes to ${mailer} ${requests ? 'with' : 'without'} a key`, async (t) => {
    const parent = await mkdtemp(join(tmpdir(), 'didsheeat-mail-'));
    t.after(() => rm(parent, { recursive: true }));
    const urls: string[] = [];
    const { mail, description } = chooseMail({
      ...parseSettings(environment),
      mail_folder: join(parent, 'outbox-mail'),
      clock: fixedClock('2026-01-02T03:04:05.000Z'),
      sendRequest: async (url) => {
        urls.push(url);
        return Response.json({ id: 'an-id' });
      },
    });

    await mail.send(MESSAGE);

    assert.equal(urls.length, requests);
    assert.equal((await readdir(parent, { recursive: true })).length, files && files + 1);
    assert.match(description, requests ? /through Resend/ : /outbox-mail/);
    assert.ok(!description.includes('re_not_a_key'));
  });
}
