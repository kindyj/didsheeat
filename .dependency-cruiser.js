/** @type {import('dependency-cruiser').IConfiguration} */
export default {
  forbidden: [
    {
      name: 'no-feature-internals',
      comment: "A feature uses another feature only through that feature's index file.",
      severity: 'error',
      from: { path: '^(client|server)/src/([^/]+)/', pathNot: '^client/src/app/' },
      to: {
        path: '^$1/src/[^/]+/',
        pathNot: [
          '^$1/src/$2/',
          '^$1/src/[^/]+/index[.]tsx?$',
          '^client/src/api/',
          '^server/src/(ports|testing)/',
        ],
      },
    },
    {
      name: 'shared-stands-alone',
      comment: 'shared/ is imported by both sides and imports neither.',
      severity: 'error',
      from: { path: '^shared/' },
      to: { path: '^(client|server)/' },
    },
    {
      name: 'no-client-to-server',
      comment: 'The client knows the server only by the schemas in shared/.',
      severity: 'error',
      from: { path: '^client/' },
      to: { path: '^server/' },
    },
    {
      name: 'no-server-to-client',
      comment: 'The server knows the client only by the schemas in shared/.',
      severity: 'error',
      from: { path: '^server/' },
      to: { path: '^client/' },
    },
    {
      name: 'no-unresolvable',
      comment: 'An import the checker cannot follow would pass every rule above.',
      severity: 'error',
      from: {},
      to: { couldNotResolve: true },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '(^|/)(dist|[.]expo)/' },
    tsConfig: { fileName: 'client/tsconfig.json' },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      extensions: ['.ts', '.tsx', '.d.ts', '.js', '.json'],
    },
  },
};
