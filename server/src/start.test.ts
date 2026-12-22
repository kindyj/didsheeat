import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const API_KEY = 're_not_a_key';

test('the server does not start with a mail key and no usable sender', async (t) => {
  const DATA_DIR = await mkdtemp(join(tmpdir(), 'didsheeat-start-'));
  t.after(() => rm(DATA_DIR, { recursive: true }));

  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    ['--import', 'tsx', join(import.meta.dirname, 'index.ts')],
    {
      env: { ...process.env, DATA_DIR, PORT: '0', RESEND_API_KEY: API_KEY, MAIL_FROM: 'nobody' },
      encoding: 'utf8',
      timeout: 60_000,
    },
  );

  assert.equal(status, 1);
  assert.match(stderr, /MAIL_FROM must be an email address/);
  assert.ok(!`${stdout}${stderr}`.includes(API_KEY));
  assert.deepEqual(await readdir(DATA_DIR), []);
});
