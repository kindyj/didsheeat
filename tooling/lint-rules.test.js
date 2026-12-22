// Proves the lint rules fire, by linting snippets as if they were files in the repository.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';

import { ESLint } from 'eslint';

const repository_root = join(import.meta.dirname, '..');
const eslint = new ESLint({ cwd: repository_root });

async function reportedRules(code, path) {
  const [report] = await eslint.lintText(code, { filePath: join(repository_root, path) });
  return report.messages.map(({ ruleId, message }) => ruleId ?? message);
}

const FEATURE_FILE = 'server/src/feedings/routes.ts';

const FORBIDDEN = [
  ['any', 'export const x: any = 1;', '@typescript-eslint/no-explicit-any'],
  ['@ts-ignore', '// @ts-ignore\nexport {};', '@typescript-eslint/ban-ts-comment'],
  [
    '@ts-expect-error',
    '// @ts-expect-error: a reason\nexport {};',
    '@typescript-eslint/ban-ts-comment',
  ],
  ['a file over 400 lines', 'export {};\n'.repeat(401), 'max-lines'],
  ['fetch', "export const reply = fetch('/');", 'no-restricted-globals'],
  ['globalThis.fetch', "export const reply = globalThis.fetch('/');", 'no-restricted-properties'],
  ['Date.now', 'export const now = Date.now();', 'no-restricted-properties'],
  ['new Date()', 'export const now = new Date();', 'no-restricted-syntax'],
  [
    'node:sqlite',
    "import { DatabaseSync } from 'node:sqlite';\nexport const open = DatabaseSync;",
    'no-restricted-imports',
  ],
  [
    'a dynamic import of node:sqlite',
    "export const sqlite = import('node:sqlite');",
    'no-restricted-syntax',
  ],
];

for (const [name, code, rule] of FORBIDDEN) {
  test(`reports ${name}`, async () => {
    assert.deepEqual(await reportedRules(code, FEATURE_FILE), [rule]);
  });
}

for (const name of ['data', 'info', 'temp', 'result', 'utils', 'manager', 'process', 'handle']) {
  test(`reports the name ${name}`, async () => {
    assert.deepEqual(await reportedRules(`export function ${name}() {}`, FEATURE_FILE), [
      'id-denylist',
    ]);
  });
}

test('an eslint-disable comment does not silence a rule', async () => {
  const code = '/* eslint-disable */\nexport const now = Date.now();';
  const reported = await reportedRules(code, FEATURE_FILE);
  assert.ok(reported.includes('no-restricted-properties'));
  assert.equal(reported.length, 2);
});

test('lets each implementation use what it wraps, and nothing else', async () => {
  const fetch_code = "export const reply = fetch('/');";
  const clock_code = 'export const now = [Date.now(), new Date()];';
  const sqlite_code =
    "import { DatabaseSync } from 'node:sqlite';\nexport const open = DatabaseSync;";
  const code_by_path = {
    'client/src/api/request.ts': fetch_code,
    'server/src/ports/system-clock.ts': clock_code,
    'server/src/ports/sqlite-database.ts': sqlite_code,
  };

  for (const [path, allowed_code] of Object.entries(code_by_path)) {
    for (const code of [fetch_code, clock_code, sqlite_code]) {
      const reported = await reportedRules(code, path);
      assert.equal(reported.length === 0, code === allowed_code, `${path}: ${code}`);
    }
  }
});

test('allows a date made from a given instant', async () => {
  assert.deepEqual(await reportedRules('export const day = new Date(0);', FEATURE_FILE), []);
});
