// Proves every action is pinned to a commit and every Docker image to a digest, and that Dependabot
// is asked to move the actions' pins.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const github = join(import.meta.dirname, '..', '.github');
const read = (...path) => readFileSync(join(github, ...path), 'utf8');

// An action, the full commit SHA, and the version that commit is, in a comment.
const PINNED = /^\s*(-\s+)?uses:\s+[\w.-]+(\/[\w.-]+)+@[0-9a-f]{40}\s+#\s*v\d+(\.\d+)*\s*$/;

// An image, its tag, and the digest of what the tag named when it was pinned.
const PINNED_IMAGE = /^\s*(image|container):\s+[\w./-]+:[\w.-]+@sha256:[0-9a-f]{64}\s*$/;

const workflow_lines = readdirSync(join(github, 'workflows'))
  .filter((name) => /\.ya?ml$/.test(name))
  .flatMap((name) => read('workflows', name).split(/\r?\n/));

test('every action is pinned by its commit SHA, with the version in a comment', () => {
  const uses = workflow_lines.filter((line) => /^\s*(-\s+)?uses:/.test(line));

  assert.ok(uses.length > 0);
  assert.deepEqual(
    uses.filter((line) => !PINNED.test(line)),
    [],
  );
});

test('every Docker image is pinned by its digest, after its tag', () => {
  // `container:` with nothing after it has its `image:` on a line of its own.
  const images = workflow_lines.filter((line) => /^\s*(image:|container:\s*\S)/.test(line));

  assert.ok(images.length > 0);
  assert.deepEqual(
    images.filter((line) => !PINNED_IMAGE.test(line)),
    [],
  );
});

test('Dependabot keeps the pinned actions current', () => {
  assert.match(read('dependabot.yml'), /^\s*-\s+package-ecosystem:\s*["']?github-actions\b/m);
});
