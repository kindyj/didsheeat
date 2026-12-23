// Runs the client's own `build:web` in npm, with stand-ins for Expo and for the step after it.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

import { findBash, run, scratchFolder } from './deploy-scratch-clone.js';

const client_package = join(import.meta.dirname, '..', 'client', 'package.json');

test('what is added to build:web, as a deploy adds --clear, reaches expo export', async (t) => {
  const folder = scratchFolder(t);
  const programs = join(folder, 'node_modules', '.bin');
  mkdirSync(programs, { recursive: true });
  const { scripts } = JSON.parse(readFileSync(client_package, 'utf8'));
  writeFileSync(join(folder, 'package.json'), JSON.stringify({ name: 'client', scripts }));
  for (const name of ['expo', 'tsx']) {
    const for_bash = `#!/bin/sh\necho "${name} $*" >>calls.txt\n`;
    writeFileSync(join(programs, name), for_bash, { mode: 0o755 });
    // npm starts a script in cmd on Windows.
    writeFileSync(join(programs, `${name}.cmd`), `@echo ${name} %*>>calls.txt\r\n`);
  }

  const { status, output } = await run(findBash(), ['-c', 'npm run build:web -- --clear'], {
    cwd: folder,
  });

  assert.equal(status, 0, output);
  const calls = readFileSync(join(folder, 'calls.txt'), 'utf8').trim().split(/\s*\n/);
  assert.deepEqual(calls, [
    'expo export --platform web --clear',
    'tsx src/install/finish-web-export.ts dist',
  ]);
});
