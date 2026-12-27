import { readFileSync } from 'node:fs';

// Read from the folder the check runs in, as every path below is.
const readManifest = (folder) => JSON.parse(readFileSync(`${folder}/package.json`, 'utf8'));
const { workspaces } = readManifest('.');

function declares(manifest, package_name) {
  const { dependencies, devDependencies, peerDependencies, optionalDependencies } = manifest;
  return [dependencies, devDependencies, peerDependencies, optionalDependencies].some(
    (section) => section !== undefined && Object.hasOwn(section, package_name),
  );
}

// A workspace's package resolves through its link to a folder outside node_modules, where
// dependency-cruiser types it `undetermined` and does not look at the importer's package.json.
// So there is one rule for each workspace that another one does not declare.
const undeclared_workspaces = workspaces.flatMap((importer) =>
  workspaces
    .filter((imported) => imported !== importer)
    .filter((imported) => !declares(readManifest(importer), readManifest(imported).name))
    .map((imported) => ({
      name: 'no-undeclared-package',
      comment: `${importer}/package.json does not declare the ${imported} workspace.`,
      severity: 'error',
      from: { path: `^${importer}/` },
      to: { path: `^${imported}/`, dependencyTypes: ['undetermined'] },
    })),
);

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
    ...undeclared_workspaces,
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
