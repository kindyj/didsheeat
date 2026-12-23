import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

import { client_url } from './icons.ts';
import { WORKER_FILE, writeShellWorker } from './write-shell-worker.ts';

function anExport(t: TestContext) {
  const folder = mkdtempSync(join(tmpdir(), 'web-export-'));
  t.after(() => rmSync(folder, { recursive: true }));
  mkdirSync(join(folder, '_expo'));
  const write = (name: string, text: string) => writeFileSync(join(folder, name), text);
  write(
    'index.html',
    '<meta name="built-at-ms" content="" /><script src="/_expo/entry-1.js" defer></script>',
  );
  write('_expo/entry-1.js', 'entry');
  write('_expo/day-1.js', 'day');
  write('icon.png', 'icon');
  write('manifest.webmanifest', '{}');
  write('metadata.json', '{}');
  return { folder, write };
}

test('lists the files of the export, the scripts its page names, and the page left to the server', (t) => {
  const { files, page_scripts, server_pages } = writeShellWorker(anExport(t).folder, 1);
  assert.deepEqual(files, ['/_expo/day-1.js', '/_expo/entry-1.js', '/icon.png', '/']);
  assert.deepEqual(page_scripts, ['/_expo/entry-1.js']);
  assert.deepEqual(server_pages, ['/google-sign-in']);
});

test('the page and the worker say when the build was made', (t) => {
  const { folder } = anExport(t);
  assert.equal(writeShellWorker(folder, 1234).built_at_ms, 1234);
  const read = (name: string) => readFileSync(join(folder, name), 'utf8');
  assert.match(read('index.html'), /<meta name="built-at-ms" content="1234" \/>/);
  assert.match(read(WORKER_FILE), /"built_at_ms":1234/);
  assert.throws(() => writeShellWorker(folder, 5678), /has no <meta name="built-at-ms"/);
});

test('the step after npm run build:web writes the worker into the folder it is given', (t) => {
  const { folder } = anExport(t);
  const manifest = JSON.parse(readFileSync(new URL('package.json', client_url), 'utf8'));
  const [, script = ''] = /^tsx (\S+) dist$/.exec(manifest.scripts['postbuild:web']) ?? [];

  const cwd = fileURLToPath(client_url);
  execFileSync(process.execPath, ['--import', 'tsx', script, folder], { cwd });

  const written_at_ms = /"built_at_ms":(\d+)/.exec(readFileSync(join(folder, WORKER_FILE), 'utf8'));
  assert.ok(Number(written_at_ms?.[1]) > 0);
});

test('what is written runs as a plain script and listens as a service worker', (t) => {
  const { folder } = anExport(t);
  writeShellWorker(folder, 1);
  const heard: string[] = [];
  const self = { addEventListener: (type: string) => heard.push(type) };
  runInNewContext(readFileSync(join(folder, WORKER_FILE), 'utf8'), { self });
  assert.deepEqual(heard.sort(), ['activate', 'fetch', 'install', 'message']);
});

test('an export whose page names no script is refused', (t) => {
  const { folder, write } = anExport(t);
  write('index.html', '<meta name="built-at-ms" content="" />');
  assert.throws(() => writeShellWorker(folder, 1), /names no script/);
});
