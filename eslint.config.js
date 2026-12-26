import js from '@eslint/js';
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

/** What only an implementation behind an interface may touch: by global name, by module, by syntax. */
const NETWORK = {
  message: 'Call the server through client/src/api/.',
  globals: ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource'],
  modules: [
    'expo/fetch',
    'undici',
    ...bothSpellings('http', 'https', 'http2', 'net', 'tls', 'dgram'),
  ],
};
const CLOCK = {
  message: 'Take the time from the Clock port.',
  globals: ['performance'],
  modules: bothSpellings('perf_hooks'),
  // `Date` itself is allowed, to make a date from a given instant.
  properties: [
    { object: 'Date', property: 'now' },
    ...onGlobalObjects('Date'),
    { object: 'process', property: 'uptime' },
  ],
  syntax: [
    "NewExpression[callee.name='Date'][arguments.length=0]",
    "CallExpression[callee.name='Date']",
    ":matches(ClassDeclaration, ClassExpression)[superClass.name='Date']",
    // With no argument it formats the current time.
    "CallExpression[arguments.length=0][callee.property.name=/^(format|formatToParts)$/][callee.object.callee.object.name='Intl'][callee.object.callee.property.name='DateTimeFormat']",
  ],
};
const CONSOLE = {
  message: 'The client writes nothing to the console.',
  globals: ['console'],
  modules: bothSpellings('console'),
};
const SQLITE = {
  message: 'Take the Database port instead.',
  modules: ['node:sqlite'],
};

const UNTRACEABLE_IMPORTS = [
  {
    selector: "ImportExpression[source.type!='Literal']",
    message: 'Write the path as a plain string, so that the import rules can read it.',
  },
  {
    selector: 'Identifier[name=/^(createRequire|getBuiltinModule)$/]',
    message: 'Use import, so that the import rules can read the path.',
  },
  ...[
    'MemberExpression[property.value=/^(createRequire|getBuiltinModule)$/]',
    "MemberExpression[object.name='module']:matches([property.name='require'], [property.value='require'])",
  ].map((selector) => ({
    selector,
    message: 'Use import, so that the import rules can read the path.',
  })),
];

// A non-null mark or a cast hides a global object's name from the rules on what is taken from it.
const WRAPPER =
  ':matches(TSNonNullExpression, TSAsExpression, TSSatisfiesExpression, TSTypeAssertion)';
const GLOBAL_OBJECT = 'Identifier.expression[name=/^(globalThis|window|self|global)$/]';
const WRAPPED_GLOBALS = [
  `MemberExpression > ${WRAPPER}.object:has(${GLOBAL_OBJECT})`,
  `VariableDeclarator[id.type='ObjectPattern'] > ${WRAPPER}.init:has(${GLOBAL_OBJECT})`,
  `AssignmentExpression[left.type='ObjectPattern'] > ${WRAPPER}.right:has(${GLOBAL_OBJECT})`,
].map((selector) => ({
  selector,
  message: 'Name a global object bare, so that the rules can read what is taken from it.',
}));

// Express types `request.body` as `any`, so nothing else makes a route check what was sent.
const REQUEST = '/^_?req(uest)?$/';
const BODY = "'body'";
const UNPARSED_BODY = [
  `:not(CallExpression[callee.name='parseBody']) > MemberExpression[object.name=${REQUEST}]:matches([property.name=${BODY}], [property.value=${BODY}])`,
  ...takenFrom(REQUEST, BODY),
  ...takenFromParameters(BODY),
].map((selector) => ({ selector, message: 'Read the body with parseBody(schema, request.body).' }));

// Express's types declare these, so nothing else keeps sign-in off cookies, or a route from
// reading the visitor's address and headers itself.
const ADDRESS_OR_HEADERS = '/^(ip|ips|headers)$/';
const DIRECT_REQUEST_READS = [
  `MemberExpression[object.name=${REQUEST}]:matches([property.name=${ADDRESS_OR_HEADERS}], [property.value=${ADDRESS_OR_HEADERS}])`,
  ...takenFrom(REQUEST, ADDRESS_OR_HEADERS),
  ...takenFromParameters(ADDRESS_OR_HEADERS),
].map((selector) => ({
  selector,
  message: 'Take the address from visitorNetwork, and a header with request.get(name).',
}));

const RESPONSE = '/^_?res(ponse)?$/';
const COOKIE = '/^(cookie|clearCookie)$/';
// The response itself, or what a chain such as `response.status(201)` hands back.
const ON_RESPONSE = `:matches([object.name=${RESPONSE}], :has(CallExpression.object Identifier.object[name=${RESPONSE}]))`;
const COOKIES = [
  `MemberExpression${ON_RESPONSE}:matches([property.name=${COOKIE}], [property.value=${COOKIE}])`,
  ...takenFrom(RESPONSE, COOKIE),
].map((selector) => ({ selector, message: 'Sign-in is a bearer token, never a cookie.' }));

/** Destructuring a key out of a variable of the given name. */
function takenFrom(object, key) {
  return [
    `VariableDeclarator[init.name=${object}] > ObjectPattern > Property[key.name=${key}]`,
    `AssignmentExpression[right.name=${object}] > ObjectPattern > Property[key.name=${key}]`,
  ];
}

/** Destructuring a key out of the request in a function's parameters. */
function takenFromParameters(key) {
  return [
    // A handler's request comes with a response or `next`.
    `:function:has(> Identifier.params[name=/^_?(res|response|next)$/]) > ObjectPattern.params > Property[key.name=${key}]`,
    `ObjectPattern[typeAnnotation.typeAnnotation.typeName.name='Request'] > Property[key.name=${key}]`,
  ];
}

function bothSpellings(...names) {
  return names.flatMap((name) => [name, `node:${name}`]);
}

function onGlobalObjects(property) {
  return ['globalThis', 'window', 'self', 'global'].map((object) => ({ object, property }));
}

/** The rules that keep the given kinds of I/O out of a file. */
function forbid(...kinds) {
  const list = (entries) =>
    kinds.flatMap((kind) => entries(kind).map((entry) => ({ ...entry, message: kind.message })));

  return {
    'no-restricted-globals': [
      'error',
      ...list(({ globals = [] }) => globals.map((name) => ({ name }))),
    ],
    'no-restricted-properties': [
      'error',
      ...list(({ globals = [], properties = [] }) => [
        ...globals.flatMap(onGlobalObjects),
        ...properties,
      ]),
    ],
    // A type is erased, so importing one reaches nothing.
    '@typescript-eslint/no-restricted-imports': [
      'error',
      { paths: list(({ modules }) => modules.map((name) => ({ name, allowTypeImports: true }))) },
    ],
    'no-restricted-syntax': [
      'error',
      ...UNTRACEABLE_IMPORTS,
      ...WRAPPED_GLOBALS,
      ...UNPARSED_BODY,
      ...DIRECT_REQUEST_READS,
      ...COOKIES,
      ...list(({ modules, syntax = [] }) => [
        ...modules.map((name) => ({ selector: `ImportExpression[source.value='${name}']` })),
        ...syntax.map((selector) => ({ selector })),
      ]),
    ],
  };
}

/** For the client, where a request is the browser's own and its headers are no visitor's. */
function forbidInClient(...kinds) {
  const rules = forbid(...kinds);
  const syntax = rules['no-restricted-syntax'].filter(
    (entry) => !DIRECT_REQUEST_READS.includes(entry),
  );
  return { ...rules, 'no-restricted-syntax': syntax };
}

export default defineConfig(
  globalIgnores(['**/dist/', '**/.expo/', '**/expo-env.d.ts', '.claude/', 'tooling/fixtures/']),
  js.configs.recommended,
  // After the line above: it turns off the core rules that the type checker covers in TypeScript.
  tseslint.configs.recommended,
  {
    // Named in full: eslint skips a file whose extension no entry names, without saying so.
    files: ['**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}'],
    // An eslint-disable comment has no effect, and is itself reported.
    linterOptions: { noInlineConfig: true },
    // For JavaScript, where no type checker says what exists: `no-undef` reports what is not here.
    // `process` also so that reading process.env is not taken for a variable of that name.
    languageOptions: {
      globals: { console: 'readonly', fetch: 'readonly', ['process']: 'readonly' },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-ignore': true, 'ts-expect-error': true, 'ts-nocheck': true },
      ],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'id-denylist': ['error', ...PLACEHOLDER_NAMES],
      'max-lines': ['error', { max: 400 }],
      ...forbid(NETWORK, CLOCK, SQLITE),
    },
  },
  { files: ['client/src/**'], rules: forbidInClient(NETWORK, CLOCK, SQLITE, CONSOLE) },
  // What is thrown here is logged, and the error from `fetch` can quote the key it was sent with,
  // so it is not attached as the cause.
  { files: ['server/src/ports/resend-mail.ts'], rules: { 'preserve-caught-error': 'off' } },
  // The implementations behind the interfaces, each let off its own rule only.
  { files: ['client/src/api/**'], rules: forbidInClient(CLOCK, SQLITE, CONSOLE) },
  {
    files: ['client/src/device/system-device.ts'],
    rules: forbidInClient(NETWORK, SQLITE, CONSOLE),
  },
  // Tests use it to see that nothing was written.
  { files: ['client/src/testing/console-calls.ts'], rules: forbidInClient(NETWORK, CLOCK, SQLITE) },
  // Tests reach the running app over HTTP, and put a stand-in in the network's place.
  {
    files: [
      'server/src/testing/test-server.ts',
      'server/src/testing/running-server.ts',
      'server/src/testing/blob-storage-for-server.ts',
    ],
    rules: forbid(CLOCK, SQLITE),
  },
  { files: ['server/src/ports/system-clock.ts'], rules: forbid(NETWORK, SQLITE) },
  { files: ['server/src/ports/sqlite-database.ts'], rules: forbid(NETWORK, CLOCK) },
  {
    files: [
      'server/src/ports/resend-mail.ts',
      'server/src/ports/google-http.ts',
      'server/src/ports/azure-blob-storage.ts',
    ],
    rules: forbid(CLOCK, SQLITE),
  },
);
