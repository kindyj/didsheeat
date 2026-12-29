import { Router } from 'express';

import { signedIn } from '../auth/index.ts';
import type { Ports } from '../ports/index.ts';
import { readStash } from './stash.ts';

export function stashRoutes(ports: Pick<Ports, 'database' | 'clock'>): Router {
  const { database, clock } = ports;
  const router = Router();

  router.get(
    '/stash',
    signedIn(ports, ({ household_id }, _request, response) => {
      response.json(readStash(database, household_id, clock.now().getTime()));
    }),
  );

  return router;
}
