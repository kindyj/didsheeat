// Proves the import rules fire, by running the real configuration on a copy of the small tree in
// fixtures/boundaries. The tree has its own client/tsconfig.json, for the `@/` alias, and its own
// package.json in each workspace, to say what that workspace declares. The copy is made outside the
// repository and given its own node_modules, so that nothing installed here decides the outcome.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';

const repository_root = join(import.meta.dirname, '..');
const DEPCRUISE = join('node_modules', 'dependency-cruiser', 'bin', 'dependency-cruiser.mjs');
// The packages the tree imports, each with the file it loads. cross-fetch loads from its own dist/,
// which the configuration's `exclude` must not drop.
const PACKAGES = {
  'cross-fetch': 'dist/index.js',
  express: 'index.js',
  'node-fetch': 'index.js',
  react: 'index.js',
  typescript: 'index.js',
  'whatwg-fetch': 'index.js',
  ws: 'index.js',
  zod: 'index.js',
};

function copyTree(t) {
  const tree = realpathSync(mkdtempSync(join(tmpdir(), 'boundaries-')));
  t.after(() => rmSync(tree, { recursive: true, force: true }));
  cpSync(join(import.meta.dirname, 'fixtures', 'boundaries'), tree, { recursive: true });
  for (const [name, main] of Object.entries(PACKAGES)) {
    const folder = join(tree, 'node_modules', name);
    mkdirSync(dirname(join(folder, main)), { recursive: true });
    writeFileSync(join(folder, main), '');
    writeFileSync(join(folder, 'package.json'), JSON.stringify({ name, main }));
  }
  // npm links a workspace into node_modules like this.
  mkdirSync(join(tree, 'node_modules', '@didsheeat'));
  symlinkSync(join(tree, 'shared'), join(tree, 'node_modules', '@didsheeat', 'shared'), 'junction');
  return tree;
}

test('reports each forbidden import, and only those', (t) => {
  const { stdout, stderr } = spawnSync(
    process.execPath,
    [
      join(repository_root, DEPCRUISE),
      ...['client', 'server', 'shared'],
      ...['--config', join(repository_root, '.dependency-cruiser.js')],
      ...['--output-type', 'json'],
    ],
    { cwd: copyTree(t), encoding: 'utf8', timeout: 60_000 },
  );
  assert.equal(stderr, '');

  const violations = JSON.parse(stdout).summary.violations.map(
    // A package's file is named by the import as written, not by where npm happened to put it.
    ({ rule, from, to, unresolvedTo }) =>
      `${rule.name}: ${from} -> ${to.includes('node_modules/') ? unresolvedTo : to}`,
  );
  assert.deepEqual(violations.sort(), [
    'no-client-to-server: client/src/feedings/screen.ts -> server/src/ports/clock.ts',
    'no-feature-internals: client/src/feedings/alias.ts -> client/src/diapers/queries.ts',
    'no-feature-internals: client/src/feedings/screen.ts -> client/src/diapers/queries.ts',
    'no-feature-internals: client/src/feedings/type-only.ts -> client/src/diapers/queries.ts',
    'no-feature-internals: server/src/feedings/routes.ts -> server/src/diapers/queries.ts',
    'no-server-to-client: server/src/feedings/routes.ts -> client/src/api/request.ts',
    'no-undeclared-package: client/src/feedings/packages.ts -> cross-fetch',
    'no-undeclared-package: client/src/feedings/packages.ts -> node-fetch',
    // client/ does not declare the shared workspace. server/ does, so its import is not here.
    'no-undeclared-package: client/src/feedings/packages.ts -> shared/src/index.ts',
    'no-undeclared-package: client/src/feedings/packages.ts -> whatwg-fetch',
    'no-undeclared-package: server/src/feedings/packages.ts -> typescript',
    'no-undeclared-package: server/src/feedings/packages.ts -> ws',
    'no-undeclared-package: shared/src/packages.ts -> express',
    'no-unresolvable: server/src/feedings/routes.ts -> ./missing.ts',
    'shared-stands-alone: shared/src/health.ts -> client/src/api/request.ts',
    'shared-stands-alone: shared/src/health.ts -> server/src/ports/clock.ts',
  ]);
});
