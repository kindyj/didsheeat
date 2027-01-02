// Proves what an install may do: `.npmrc` turns install scripts off and holds new versions back,
// nothing here counts on a script that npm then skips, and CI and the deploy install the lockfile.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const repository_root = join(import.meta.dirname, '..');
const read = (...path) => readFileSync(join(repository_root, ...path), 'utf8');
const readManifest = (...folder) => JSON.parse(read(...folder, 'package.json'));

test('.npmrc runs no install script, and waits seven days for a new version', () => {
  const settings = read('.npmrc')
    .split(/\r?\n/)
    .filter((line) => line !== '' && !line.startsWith('#'));

  assert.deepEqual(settings, ['ignore-scripts=true', 'min-release-age=7']);
});

// npm runs these by itself, on an install or a pack. With scripts ignored it runs none of them.
const LIFECYCLE =
  /^(preinstall|install|postinstall|prepare|prepublish|prepublishOnly|prepack|postpack|dependencies)$/;

test('no package.json of the repository counts on a script that npm would skip', () => {
  const folders = ['.', ...readManifest().workspaces];
  const skipped = folders.flatMap((folder) => {
    const names = Object.keys(readManifest(folder).scripts);
    // A `pre` or `post` script runs around the script it is named after.
    const isAround = (name) =>
      /^(pre|post)/.test(name) && names.includes(name.replace(/^(pre|post)/, ''));
    return names
      .filter((name) => LIFECYCLE.test(name) || isAround(name))
      .map((name) => `${folder}: ${name}`);
  });

  assert.deepEqual(skipped, []);
});

test('the git hook is installed by a script that npm test runs first, and the README names', () => {
  const { scripts } = readManifest();

  assert.equal(scripts.hooks, 'node tooling/install-hooks.js');
  assert.match(scripts.test, /^npm run hooks && /);
  assert.match(read('README.md'), /^npm ci\r?\nnpm run hooks\r?$/m);
});

const installers = [
  ...readdirSync(join(repository_root, '.github', 'workflows')).map((name) =>
    join('.github', 'workflows', name),
  ),
  ...readdirSync(join(repository_root, 'scripts')).map((name) => join('scripts', name)),
];

test('CI and the deploy install with npm ci, never npm install', () => {
  const commands = (path) =>
    read(path)
      .split(/\r?\n/)
      .filter((line) => !/^\s*#/.test(line))
      .join('\n');
  const installing = installers.filter((path) =>
    /\bnpm\s+(install|i|add|update)\b/.test(commands(path)),
  );

  assert.deepEqual(installing, []);
  for (const path of [join('.github', 'workflows', 'ci.yml'), join('scripts', 'deploy.sh')]) {
    assert.match(commands(path), /\bnpm ci\b/, path);
  }
});
