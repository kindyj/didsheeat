// Proves that lint runs the check on the standard-owned files, and that the check fails when one of
// them is changed. It works on a copy of those files outside the repository.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFileSync, cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const repository_root = join(import.meta.dirname, '..');
const read = (name) => JSON.parse(readFileSync(join(repository_root, name), 'utf8'));
const CHECK = 'tooling/check-standard.js';
const CHANGED = '.prettierrc.json';

function copyStandard(t) {
  const copy = mkdtempSync(join(tmpdir(), 'standard-'));
  t.after(() => rmSync(copy, { recursive: true, force: true }));
  for (const path of ['package.json', 'standard.json', ...Object.keys(read('standard.json').files)])
    cpSync(join(repository_root, path), join(copy, path));
  return copy;
}

function runCheck(copy) {
  return spawnSync(process.execPath, [CHECK], { cwd: copy, encoding: 'utf8', timeout: 60_000 });
}

test('the check passes on the files as they are, and fails when a listed one is changed', (t) => {
  const copy = copyStandard(t);
  const unchanged = runCheck(copy);
  assert.equal(unchanged.status, 0, unchanged.stderr);

  appendFileSync(join(copy, CHANGED), '\n');
  const changed = runCheck(copy);
  assert.equal(changed.status, 1);
  assert.ok(changed.stderr.includes(`${CHANGED} differs from the standard`), changed.stderr);
});

test('npm run lint runs the check, and stops when it fails', () => {
  const commands = read('package.json').scripts.lint.split(' && ');
  assert.ok(commands.includes(`node ${CHECK}`), commands.join('\n'));
  // Any other separator would let lint pass after a command that failed.
  assert.doesNotMatch(commands.join(' '), /[;|&]/);
});
