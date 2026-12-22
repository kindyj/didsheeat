import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

const PLACEHOLDER_NAMES = [
  'data',
  'info',
  'temp',
  'result',
  'utils',
  'manager',
  'process',
  'handle',
];

const NO_FETCH = 'Call the server through client/src/api/.';
const NO_CLOCK = 'Take the time from the Clock port.';
const NO_SQLITE = 'Take the Database port instead.';

const GLOBAL_OBJECTS = ['globalThis', 'window', 'self', 'global'];

const FETCH_GLOBALS = ['fetch', 'XMLHttpRequest'].map((name) => ({ name, message: NO_FETCH }));
const FETCH_PROPERTIES = GLOBAL_OBJECTS.map((object) => ({
  object,
  property: 'fetch',
  message: NO_FETCH,
}));
const CLOCK_PROPERTIES = [{ object: 'Date', property: 'now', message: NO_CLOCK }];
const CLOCK_SYNTAX = [
  { selector: "NewExpression[callee.name='Date'][arguments.length=0]", message: NO_CLOCK },
  { selector: "CallExpression[callee.name='Date']", message: NO_CLOCK },
];
const SQLITE_SYNTAX = [
  { selector: "ImportExpression[source.value='node:sqlite']", message: NO_SQLITE },
];

export default defineConfig(
  globalIgnores(['**/dist/', '**/.expo/', '**/expo-env.d.ts', '.claude/', 'tooling/fixtures/']),
  tseslint.configs.recommended,
  {
    // An eslint-disable comment has no effect, and is itself reported.
    linterOptions: { noInlineConfig: true },
    // Declared so that reading process.env is not taken for a variable named `process`.
    languageOptions: { globals: { ['process']: 'readonly' } },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-ignore': true, 'ts-expect-error': true, 'ts-nocheck': true },
      ],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'id-denylist': ['error', ...PLACEHOLDER_NAMES],
      'max-lines': ['error', { max: 400 }],
      'no-restricted-globals': ['error', ...FETCH_GLOBALS],
      'no-restricted-imports': ['error', { name: 'node:sqlite', message: NO_SQLITE }],
      'no-restricted-properties': ['error', ...FETCH_PROPERTIES, ...CLOCK_PROPERTIES],
      'no-restricted-syntax': ['error', ...CLOCK_SYNTAX, ...SQLITE_SYNTAX],
    },
  },
  // The implementations behind the interfaces, each let off its own rule only.
  {
    // The test server's file is here because tests reach the running app over HTTP.
    files: ['client/src/api/**', 'server/src/testing/test-server.ts'],
    rules: {
      'no-restricted-globals': 'off',
      'no-restricted-properties': ['error', ...CLOCK_PROPERTIES],
    },
  },
  {
    files: ['server/src/ports/system-clock.ts'],
    rules: {
      'no-restricted-properties': ['error', ...FETCH_PROPERTIES],
      'no-restricted-syntax': ['error', ...SQLITE_SYNTAX],
    },
  },
  {
    files: ['server/src/ports/sqlite-database.ts'],
    rules: {
      'no-restricted-imports': 'off',
      'no-restricted-syntax': ['error', ...CLOCK_SYNTAX],
    },
  },
);
