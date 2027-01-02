// Runs the client's own `build:web` in npm, with stand-ins for Expo and for the step after it.
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

import { findBash, run, scratchFolder } from './deploy-scratch-clone.js';

const repository_root = join(import.meta.dirname, '..');
const client = join(repository_root, 'client');
const tsx_cli = join(repository_root, 'node_modules', 'tsx', 'dist', 'cli.mjs');

// Notes what it was started with, and leaves with the exit code asked for.
const noting = (name, exit_code) =>
  `require('node:fs').appendFileSync('calls.txt', ['${name}', ...process.argv.slice(2)].join(' ') + '\\n');
process.exitCode = ${exit_code};
`;

/** Runs `npm run build:web -- --clear` in a copy of the client that has stand-ins. */
async function buildWeb(t, expo_exit_code) {
  const folder = scratchFolder(t);
  const write = (path, text, options) => {
    mkdirSync(join(folder, path, '..'), { recursive: true });
    writeFileSync(join(folder, path), text, options);
  };
  const { scripts } = JSON.parse(readFileSync(join(client, 'package.json'), 'utf8'));
  write('client/package.json', JSON.stringify({ name: 'client', scripts }));
  write('node_modules/expo/package.json', JSON.stringify({ name: 'expo' }));
  write('node_modules/expo/bin/cli', noting('expo', expo_exit_code));
  // Node cannot load an `enum` by itself: the step runs only if it is given what loads TypeScript.
  write('client/src/install/finish-web-export.ts', `enum Step {}\n${noting('finish', 0)}`);
  const build_script = join('src', 'install', 'build-web.ts');
  copyFileSync(join(client, build_script), join(folder, 'client', build_script));
  const for_bash = `#!/bin/sh\nexec node "${tsx_cli.replaceAll('\\', '/')}" "$@"\n`;
  write('node_modules/.bin/tsx', for_bash, { mode: 0o755 });
  // npm starts a script in cmd on Windows.
  write('node_modules/.bin/tsx.cmd', `@node "${tsx_cli}" %*\r\n`);

  const { status, output } = await run(findBash(), ['-c', 'npm run build:web -- --clear'], {
    cwd: join(folder, 'client'),
  });

  const calls_file = join(folder, 'client', 'calls.txt');
  assert.ok(existsSync(calls_file), output);
  return { status, output, calls: readFileSync(calls_file, 'utf8').trim().split('\n') };
}

test('build:web hands what is added to it to expo export, then finishes the export', async (t) => {
  const { status, output, calls } = await buildWeb(t, 0);

  assert.equal(status, 0, output);
  assert.deepEqual(calls, ['expo export --platform web --clear', 'finish dist']);
});

test('an export that fails is not finished, and build:web fails', async (t) => {
  const { status, calls } = await buildWeb(t, 1);

  assert.notEqual(status, 0);
  assert.deepEqual(calls, ['expo export --platform web --clear']);
});
