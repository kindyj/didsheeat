import { babyWriteSchema, idPathSchema, type BabyList } from '@didsheeat/shared';
import { Router } from 'express';

import { signedIn } from '../auth/index.ts';
import { checkChangeTime } from '../change-time.ts';
import type { Ports } from '../ports/index.ts';
import { parseAddress, parseBody } from '../reply-error.ts';
import { listBabies, saveBaby } from './babies.ts';

export function babyRoutes(ports: Pick<Ports, 'database' | 'clock'>): Router {
  const { database, clock } = ports;
  const router = Router();

  router.get(
    '/babies',
    signedIn(ports, ({ household_id }, _request, response) => {
      const reply: BabyList = { babies: listBabies(database, household_id) };
      response.json(reply);
    }),
  );

  router.put(
    '/babies/:id',
    signedIn(ports, ({ household_id }, request, response) => {
      const { id } = parseAddress(idPathSchema, request.params);
      const baby = parseBody(babyWriteSchema, request.body);
      checkChangeTime(clock, baby.updated_at_ms);
      const now_ms = clock.now().getTime();
      response.json(saveBaby(database, household_id, { id, baby, now_ms }));
    }),
  );

  return router;
}
