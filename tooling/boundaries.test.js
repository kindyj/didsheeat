// Proves the import rules fire, on the small tree in fixtures/boundaries.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';

import { cruise } from 'dependency-cruiser';

import configuration from '../.dependency-cruiser.js';

test('reports each forbidden import, and only those', async () => {
  const { forbidden, options } = configuration;
  const { output } = await cruise(['client', 'server', 'shared'], {
    ...options,
    baseDir: join(import.meta.dirname, 'fixtures', 'boundaries'),
    ruleSet: { forbidden },
    validate: true,
  });

  const violations = output.summary.violations.map(
    ({ rule, from, to }) => `${rule.name}: ${from} -> ${to}`,
  );
  assert.deepEqual(violations.sort(), [
    'no-client-to-server: client/src/feedings/screen.ts -> server/src/ports/clock.ts',
    'no-feature-internals: client/src/feedings/screen.ts -> client/src/diapers/queries.ts',
    'no-feature-internals: server/src/feedings/routes.ts -> server/src/diapers/queries.ts',
    'no-server-to-client: server/src/feedings/routes.ts -> client/src/api/request.ts',
    'no-unresolvable: server/src/feedings/routes.ts -> ./missing.ts',
    'shared-stands-alone: shared/src/health.ts -> client/src/api/request.ts',
    'shared-stands-alone: shared/src/health.ts -> server/src/ports/clock.ts',
  ]);
});
