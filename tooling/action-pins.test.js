// Proves every action is pinned to a commit, and that Dependabot is asked to move the pins.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const github = join(import.meta.dirname, '..', '.github');
const read = (...path) => readFileSync(join(github, ...path), 'utf8');

// An action, the full commit SHA, and the version that commit is, in a comment.
const PINNED = /^\s*(-\s+)?uses:\s+[\w.-]+(\/[\w.-]+)+@[0-9a-f]{40}\s+#\s*v\d+(\.\d+)*\s*$/;

test('every action is pinned by its commit SHA, with the version in a comment', () => {
  const uses = readdirSync(join(github, 'workflows'))
    .filter((name) => /\.ya?ml$/.test(name))
    .flatMap((name) => read('workflows', name).split(/\r?\n/))
    .filter((line) => /^\s*(-\s+)?uses:/.test(line));

  assert.ok(uses.length > 0);
  assert.deepEqual(
    uses.filter((line) => !PINNED.test(line)),
    [],
  );
});

test('Dependabot keeps the pinned actions current', () => {
  assert.match(read('dependabot.yml'), /^\s*-\s+package-ecosystem:\s*["']?github-actions\b/m);
});
