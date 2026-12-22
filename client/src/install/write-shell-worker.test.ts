import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { runInNewContext } from 'node:vm';

import { WORKER_FILE, writeShellWorker } from './write-shell-worker.ts';

function anExport(t: TestContext) {
  const folder = mkdtempSync(join(tmpdir(), 'web-export-'));
  t.after(() => rmSync(folder, { recursive: true }));
  mkdirSync(join(folder, '_expo'));
  const write = (name: string, text: string) => writeFileSync(join(folder, name), text);
  write('index.html', '<head></head><script src="/_expo/entry-1.js" defer></script>');
  write('_expo/entry-1.js', 'entry');
  write('_expo/day-1.js', 'day');
  write('icon.png', 'icon');
  write('manifest.webmanifest', '{}');
  write('metadata.json', '{}');
  return { folder, write };
}

test('lists the files of the export, and the scripts its page names', (t) => {
  const { files, page_scripts } = writeShellWorker(anExport(t).folder);
  assert.deepEqual(files, ['/_expo/day-1.js', '/_expo/entry-1.js', '/icon.png', '/']);
  assert.deepEqual(page_scripts, ['/_expo/entry-1.js']);
});

test('the same files make the same build, and any change another', (t) => {
  const { folder, write } = anExport(t);
  const first = writeShellWorker(folder);
  assert.deepEqual(writeShellWorker(folder), first);
  write('icon.png', 'another icon');
  assert.notEqual(writeShellWorker(folder).build, first.build);
});

test('what is written runs as a plain script and listens as a service worker', (t) => {
  const { folder } = anExport(t);
  writeShellWorker(folder);
  const heard: string[] = [];
  const self = { addEventListener: (type: string) => heard.push(type) };
  runInNewContext(readFileSync(join(folder, WORKER_FILE), 'utf8'), { self });
  assert.deepEqual(heard.sort(), ['activate', 'fetch', 'install', 'message']);
});

test('an export whose page names no script is refused', (t) => {
  const { folder, write } = anExport(t);
  write('index.html', '<head></head>');
  assert.throws(() => writeShellWorker(folder), /names no script/);
});
