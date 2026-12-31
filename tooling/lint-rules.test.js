// Proves the lint rules fire, by linting snippets as if they were files in the repository.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

const GLOBAL = 'no-restricted-globals';
const IMPORT = '@typescript-eslint/no-restricted-imports';
const PROPERTY = 'no-restricted-properties';
const SYNTAX = 'no-restricted-syntax';
const TS_COMMENT = '@typescript-eslint/ban-ts-comment';

const FORBIDDEN = [
  ['export const x: any = 1;', '@typescript-eslint/no-explicit-any'],
  ['// @ts-ignore\nexport {};', TS_COMMENT],
  ['// @ts-expect-error: a reason\nexport {};', TS_COMMENT],
  ['// @ts-nocheck\nexport {};', TS_COMMENT],

  ["export const reply = fetch('/');", GLOBAL],
  ['export const request = new XMLHttpRequest();', GLOBAL],
  ["export const socket = new WebSocket('/');", GLOBAL],
  ["export const source = new EventSource('/');", GLOBAL],
  ["export const reply = globalThis.fetch('/');", PROPERTY],
  ["export const reply = window.fetch('/');", PROPERTY],
  ["export const reply = self.fetch('/');", PROPERTY],
  ["export const reply = global.fetch('/');", PROPERTY],
  ["export const socket = new globalThis.WebSocket('/');", PROPERTY],
  ["export { fetch } from 'expo/fetch';", IMPORT],
  ["export { request } from 'node:http';", IMPORT],
  ["export { request } from 'node:https';", IMPORT],
  ["export { request } from 'https';", IMPORT],
  ["export { connect } from 'node:http2';", IMPORT],
  ["export { connect } from 'node:net';", IMPORT],
  ["export { connect } from 'node:tls';", IMPORT],
  ["export { createSocket } from 'node:dgram';", IMPORT],
  ["export { request } from 'undici';", IMPORT],
  ["export { Pool } from 'pg';", IMPORT],
  ["export const pg = import('pg');", SYNTAX],
  ["export const http = import('node:http');", SYNTAX],

  ['export const now = Date.now();', PROPERTY],
  ['export const now = new Date();', SYNTAX],
  ['export const now = Date();', SYNTAX],
  ['export const now = globalThis.Date.now();', PROPERTY],
  ['export const now = new globalThis.Date();', PROPERTY],
  ['export const now = performance.now();', GLOBAL],
  ['export const now = globalThis.performance.now();', PROPERTY],
  ["export { performance } from 'node:perf_hooks';", IMPORT],

  ["export { DatabaseSync } from 'node:sqlite';", IMPORT],
  ["export const sqlite = import('node:sqlite');", SYNTAX],
  ['export const sqlite = import(`node:sqlite`);', SYNTAX],
  ["export const sqlite = process.getBuiltinModule('node:sqlite');", SYNTAX],
  ["import module from 'node:module';\nexport const load = module.createRequire('/');", SYNTAX],

  ["export const reply = globalThis!.fetch('/');", SYNTAX],
  ["export const reply = (window as Window).fetch('/');", SYNTAX],
  ["export const reply = (self satisfies Window).fetch('/');", SYNTAX],
  ["export const reply = (<Window>global).fetch('/');", SYNTAX],
  ["export const reply = (globalThis as unknown as Window).fetch('/');", SYNTAX],
  ["export const reply = (globalThis as unknown as object as Window).fetch('/');", SYNTAX],
  ['export const flag = (globalThis as Flags).FLAG;', SYNTAX],
  ['const { fetch: send } = globalThis!;\nexport const reply = send;', SYNTAX],
  ['export let send = null;\n({ fetch: send } = window as Window);', SYNTAX],
  ["export const sqlite = process['getBuiltinModule']('node:sqlite');", SYNTAX],
  ["export const load = module['createRequire']('/');", SYNTAX],
  ["export const sqlite = module.require('node:sqlite');", SYNTAX],
  ["export const sqlite = module['require']('node:sqlite');", SYNTAX],
  ['export class Instant extends Date {}', SYNTAX],
  ['export const Instant = class extends Date {};', SYNTAX],
  ['export const today = new Intl.DateTimeFormat().format();', SYNTAX],
  ["export const today = Intl.DateTimeFormat('en').formatToParts();", SYNTAX],
  ['export const seconds = process.uptime();', PROPERTY],
  ["export const seconds = process['uptime']();", PROPERTY],
];

for (const [code, rule] of FORBIDDEN) {
  test(`reports ${code.replaceAll('\n', ' ')}`, async () => {
    assert.deepEqual(await reportedRules(code, FEATURE_FILE), [rule]);
  });
}

const CONSOLE_CODE = [
  ["console.log('words');", GLOBAL],
  ["const { log } = console;\nlog('words');", GLOBAL],
  ["globalThis.console.log('words');", PROPERTY],
  ["window.console.log('words');", PROPERTY],
  ["self.console.log('words');", PROPERTY],
  ["global.console.log('words');", PROPERTY],
  ["const { console: written } = globalThis;\nwritten.log('words');", PROPERTY],
  ["export { log } from 'node:console';", IMPORT],
];
for (const [code, rule] of CONSOLE_CODE) {
  test(`the client may not write to the console by ${code.replaceAll('\n', ' ')}`, async () => {
    for (const path of ['auth/sign-out.ts', 'api/request.ts', 'device/system-device.ts']) {
      assert.deepEqual(await reportedRules(code, `client/src/${path}`), [rule]);
    }
    for (const path of ['client/src/testing/console-calls.ts', 'server/src/index.ts']) {
      assert.deepEqual(await reportedRules(code, path), []);
    }
  });
}

const ORDINARY_CODE = [
  'export const href = (globalThis.location as Location).href;',
  'export const name = (value as Window).name;',
  'export const element = document.body!.firstChild;',
  'export const scope = self as unknown as Window;',
  'export const environment = process.env;',
  "export const seen = loader.require('name');",
  'export class Instant extends Calendar {}',
  "export const day = new Intl.DateTimeFormat('en').format(new Date(0));",
  'export const count = new Intl.NumberFormat().format();',
  'export const name = (find(window!) as Entry).name;',
  '(globalThis as { FLAG?: boolean }).FLAG = true;',
  "(self as unknown as ServiceWorkerGlobalScope).addEventListener('install', listener);",
];
for (const code of ORDINARY_CODE) {
  test(`allows ${code}`, async () => {
    assert.deepEqual(await reportedRules(code, FEATURE_FILE), []);
  });
}

test('reports a file over 400 lines', async () => {
  assert.deepEqual(await reportedRules('export {};\n'.repeat(400), FEATURE_FILE), []);
  assert.deepEqual(await reportedRules('export {};\n'.repeat(401), FEATURE_FILE), ['max-lines']);
});

for (const name of ['data', 'info', 'temp', 'result', 'utils', 'manager', 'process', 'handle']) {
  test(`reports the name ${name}`, async () => {
    assert.deepEqual(await reportedRules(`export function ${name}() {}`, FEATURE_FILE), [
      'id-denylist',
    ]);
  });
}

for (const extension of ['js', 'jsx', 'mjs', 'cjs', 'ts', 'tsx', 'mts', 'cts']) {
  test(`applies to a .${extension} file`, async () => {
    const code = "export const seen = [Date.now(), fetch('/')];";
    for (const folder of ['client/src/health', 'server/src/health', 'shared/src']) {
      assert.deepEqual(await reportedRules(code, `${folder}/a.${extension}`), [PROPERTY, GLOBAL]);
    }
  });
}

test('an eslint-disable comment does not silence a rule', async () => {
  const code = '/* eslint-disable */\nexport const now = Date.now();';
  const reported = await reportedRules(code, FEATURE_FILE);
  assert.ok(reported.includes(PROPERTY));
  assert.equal(reported.length, 2);
});

const FETCH_CODE = [
  "export const reply = fetch('/');",
  "export const reply = globalThis.fetch('/');",
];
const SOCKET_CODE = [
  "export { createServer } from 'node:net';",
  "export { TLSSocket } from 'node:tls';",
];
const PG_CODE = ["export { Pool } from 'pg';", "export const pg = import('pg');"];
const NETWORK_CODE = [
  ...FETCH_CODE,
  ...SOCKET_CODE,
  ...PG_CODE,
  "export { fetch } from 'expo/fetch';",
  "export const http = import('node:http');",
];
const CLOCK_CODE = [
  'export const now = Date.now();',
  'export const now = new Date();',
  'export const now = performance.now();',
];
const SQLITE_CODE = [
  "export { DatabaseSync } from 'node:sqlite';",
  "export const sqlite = import('node:sqlite');",
];

// Each file with the only code it is let off for.
const ALLOWED_CODE = [
  ['client/src/api/request.ts', NETWORK_CODE],
  ['server/src/testing/test-server.ts', NETWORK_CODE],
  ['client/src/device/system-device.ts', CLOCK_CODE],
  ['server/src/ports/system-clock.ts', CLOCK_CODE],
  ['server/src/ports/sqlite-database.ts', SQLITE_CODE],
  ['server/src/ports/resend-mail.ts', NETWORK_CODE],
  ['server/src/ports/google-http.ts', NETWORK_CODE],
  ['server/src/ports/postgres/sign-in.ts', FETCH_CODE],
  ['server/src/testing/postgres-stub.ts', SOCKET_CODE],
  ['server/src/ports/postgres/column-types.ts', PG_CODE],
  ['server/src/ports/postgres/migrate.ts', PG_CODE],
  ['server/src/ports/postgres/postgres-database.ts', PG_CODE],
  ['server/src/testing/test-database.ts', PG_CODE],
  // Neighbours of those files, which are let off nothing.
  ['client/src/device/device.ts', []],
  ['client/src/app/index.tsx', []],
  ['client/src/session.ts', []],
  ['server/src/api/routes.ts', []],
  ['server/src/testing/seed.ts', []],
  ['server/src/testing/self-signed-certificate.ts', []],
  ['server/src/ports/postgres/start-database.ts', []],
  ['server/src/ports/memory-mail.ts', []],
  ['server/src/ports/google.ts', []],
  ['server/src/auth/google-sign-in.ts', []],
];

for (const [path, allowed_code] of ALLOWED_CODE) {
  test(`${path} may use ${allowed_code.length ? 'what it wraps, and nothing else' : 'none of it'}`, async () => {
    for (const code of [...NETWORK_CODE, ...CLOCK_CODE, ...SQLITE_CODE]) {
      const reported = await reportedRules(code, path);
      assert.equal(reported.length === 0, allowed_code.includes(code), code);
    }
  });
}

// One file with no list of its own, and one of each kind that has.
const BODY_PATHS = [
  FEATURE_FILE,
  'client/src/api/request.ts',
  'server/src/ports/resend-mail.ts',
  'server/src/ports/postgres/sign-in.ts',
  'server/src/testing/test-server.ts',
];
const UNPARSED_BODY_CODE = [
  'export const read = (request) => request.body.email;',
  "export const read = (request) => request['body'];",
  'export const read = (request) => parseBody(schema, request.body.email);',
  'export const read = (request) => {\n  const { body } = request;\n  return body;\n};',
  'export const read = (request, body) => {\n  ({ body } = request);\n  return body;\n};',
  'export const read = ({ body }, response) => response.json(body);',
  'export const read = (caregiver, { body: sent }, response) => response.json(sent);',
  'export const read = ({ body }: Request) => body;',
];

for (const code of UNPARSED_BODY_CODE) {
  test(`reports ${code.replaceAll('\n', ' ')}`, async () => {
    for (const path of BODY_PATHS) {
      assert.deepEqual(await reportedRules(code, path), [SYNTAX], path);
    }
  });
}

test('allows a request body given to parseBody', async () => {
  const code = 'export const read = (request) => parseBody(signUpRequestSchema, request.body);';
  for (const path of BODY_PATHS) {
    assert.deepEqual(await reportedRules(code, path), [], path);
  }
});

const VISITOR_ADDRESS_FILE = 'server/src/auth/visitor-address.ts';
const REQUEST_READ_CODE = [
  'export const read = (request) => request.ip;',
  'export const read = (req) => req.ips;',
  "export const read = (_request) => _request['headers'];",
  'export const read = (request) => {\n  const { ip } = request;\n  return ip;\n};',
  'export const read = (request, ips) => {\n  ({ ips } = request);\n  return ips;\n};',
  'export const read = ({ headers }, response) => response.json(headers);',
  'export const read = ({ ip }: Request) => ip;',
  'export const read = (request) => request.header(name);',
  'export const read = (request) => request.rawHeaders;',
  'export const read = (request) => request.socket.remoteAddress;',
  "export const read = (req) => req['connection']['remoteAddress'];",
  'export const read = (request) => {\n  const { remoteAddress } = request.socket;\n  return remoteAddress;\n};',
  'export const read = (caregiver, { headers }, response) => response.json(headers);',
];
const COOKIE_CODE = [
  "export const write = (response) => response.cookie('name', 'value');",
  "export const write = (res) => res['clearCookie']('name');",
  "export const write = (response) => response.status(201).cookie('name', 'value');",
  "export const write = (response) => response.status(201).type('text').clearCookie('name');",
  "export const write = (response) => response.status(201).type('text').vary('a').location('/').links(more).cookie('name', 'value');",
  'export const write = (response) => {\n  const { cookie } = response;\n  return cookie;\n};',
  'export const write = (response, clearCookie) => {\n  ({ clearCookie } = response);\n  return clearCookie;\n};',
  "export const write = (response) => response.append('Set-Cookie', 'a=b');",
  "export const write = (res) => res.set('set-cookie', 'a=b');",
  "export const write = (response) => response.status(201).setHeader('Set-Cookie', 'a=b');",
  "export const write = (response) => response.header('SET-COOKIE', 'a=b');",
  "export const write = (response) => response.set({ 'Set-Cookie': 'a=b' });",
  "export const write = (request, { cookie }) => cookie('name', 'value');",
  "export const write = ({ clearCookie }: Response) => clearCookie('name');",
];
const SERVER_PATHS = [
  ...BODY_PATHS.filter((path) => path.startsWith('server/')),
  VISITOR_ADDRESS_FILE,
];

for (const [paths, rows] of [
  [SERVER_PATHS, REQUEST_READ_CODE],
  [[...BODY_PATHS, VISITOR_ADDRESS_FILE], COOKIE_CODE],
]) {
  for (const code of rows) {
    test(`reports ${code.replaceAll('\n', ' ')}`, async () => {
      for (const path of paths) {
        assert.deepEqual(await reportedRules(code, path), [SYNTAX], path);
      }
    });
  }
}

test('allows the client to read the headers of a browser request', async () => {
  const code = 'export const read = (request) => request.headers;';
  const paths = [
    'client/src/install/shell-worker.ts',
    'client/src/api/request.ts',
    'client/src/device/system-device.ts',
    'client/src/testing/console-calls.ts',
  ];
  for (const path of paths) {
    assert.deepEqual(await reportedRules(code, path), [], path);
  }
});

test('allows the rest of a request and a response', async () => {
  const code = [
    'export const read = (request) => request.get(header);',
    'export const answer = (response) => response.status(200).json(response.headers);',
    'export const address = (visitor) => visitor.socket.remoteAddress;',
    'export const jar = (store) => store.cookie;',
  ].join('\n');
  for (const path of BODY_PATHS) {
    assert.deepEqual(await reportedRules(code, path), [], path);
  }
});

const PASSING_READS = [
  'export const read = (store, response) => store.parse(response.headers).cookie;',
  'export const read = (response, { headers }) => response.json(headers);',
  "export const write = (response) => response.set('Cache-Control', 'no-store');",
  "export const write = (headers) => headers.append('Set-Cookie', 'a=b');",
];
for (const code of PASSING_READS) {
  test(`allows ${code}`, async () => {
    assert.deepEqual(await reportedRules(code, FEATURE_FILE), []);
  });
}

test('allows shared and tooling code to read the headers of a request', async () => {
  const code = 'export const read = (request) => request.headers;';
  for (const path of ['shared/src/a.ts', 'tooling/a.js']) {
    assert.deepEqual(await reportedRules(code, path), [], path);
  }
});

test(`${VISITOR_ADDRESS_FILE} reads what it reads today`, async () => {
  const code = readFileSync(join(repository_root, VISITOR_ADDRESS_FILE), 'utf8');
  assert.deepEqual(await reportedRules(code, VISITOR_ADDRESS_FILE), []);
});

test('reports an error thrown without its cause, everywhere but the mail sender', async () => {
  const code = `export function send(go) {
  try {
    go();
  } catch (error) {
    throw new Error(String(error));
  }
}`;
  const paths = [
    FEATURE_FILE,
    'server/src/ports/google-http.ts',
    'server/src/ports/memory-mail.ts',
  ];
  for (const path of paths) {
    assert.deepEqual(await reportedRules(code, path), ['preserve-caught-error'], path);
  }
  assert.deepEqual(await reportedRules(code, 'server/src/ports/resend-mail.ts'), []);
});

test('allows the global Buffer in a JavaScript file', async () => {
  const code = "export const bytes = Buffer.from('a');";
  assert.deepEqual(await reportedRules(code, 'tooling/a.js'), []);
});

test('reports an undeclared name in a JavaScript file', async () => {
  assert.deepEqual(await reportedRules('export const seen = missing;', 'tooling/a.js'), [
    'no-undef',
  ]);
});

test('allows a date made from a given instant, and a type from a network module', async () => {
  assert.deepEqual(await reportedRules('export const day = new Date(0);', FEATURE_FILE), []);
  const type_import = "import type { Server } from 'node:http';\nexport type Running = Server;";
  assert.deepEqual(await reportedRules(type_import, FEATURE_FILE), []);
});
