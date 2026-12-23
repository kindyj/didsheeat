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
      name: 'no-undeclared-package',
      comment:
        "A workspace imports only what its own package.json declares. npm puts other packages' " +
        'dependencies where an undeclared import would still load them.',
      severity: 'error',
      from: {},
      to: { dependencyTypes: ['npm-no-pkg', 'npm-unknown'] },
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
    // The workspaces' own build output only: many packages are loaded from their own dist/ folder,
    // and leaving those out of the graph would hide the import from every rule.
    exclude: { path: '^(client|server|shared)/(dist|[.]expo)/' },
    tsConfig: { fileName: 'client/tsconfig.json' },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      extensions: ['.ts', '.tsx', '.d.ts', '.js', '.json'],
    },
  },
};
