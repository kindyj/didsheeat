import {
  babyWriteSchema,
  entryChangesQuerySchema,
  entryDeletionQuerySchema,
  idPathSchema,
  type BabyList,
} from '@didsheeat/shared';
import { Router } from 'express';

import { signedIn } from '../auth/index.ts';
import { checkInstants } from '../instants.ts';
import type { Ports } from '../ports/index.ts';
import { parseAddress, parseBody, ReplyError } from '../reply-error.ts';
import { listBabies, listBabyChanges, saveBaby } from './babies.ts';
import { deleteBaby } from './delete-baby.ts';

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

  router.get(
    '/babies/changes',
    signedIn(ports, ({ household_id }, request, response) => {
      const { since } = parseAddress(entryChangesQuerySchema, request.query);
      response.json(listBabyChanges(database, household_id, since));
    }),
  );

  router.put(
    '/babies/:id',
    signedIn(ports, ({ household_id }, request, response) => {
      const { id } = parseAddress(idPathSchema, request.params);
      const baby = parseBody(babyWriteSchema, request.body);
      checkInstants(clock, baby.updated_at_ms);
      const now_ms = clock.now().getTime();
      response.json(saveBaby(database, household_id, { id, baby, now_ms }));
    }),
  );

  router.delete(
    '/babies/:id',
    signedIn(ports, (caregiver, request, response) => {
      const { id } = parseAddress(idPathSchema, request.params);
      const { updated_at_ms } = parseAddress(entryDeletionQuerySchema, request.query);
      checkInstants(clock, updated_at_ms);
      const baby = deleteBaby(database, caregiver, { id, updated_at_ms });
      if (!baby) throw new ReplyError(404, 'That baby is not in your household.');
      response.json(baby);
    }),
  );

  return router;
}
