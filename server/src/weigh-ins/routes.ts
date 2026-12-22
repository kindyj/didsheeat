import {
  entryChangesQuerySchema,
  entryDeletionQuerySchema,
  entryRangeQuerySchema,
  idPathSchema,
  weighInWriteSchema,
  type WeighInList,
} from '@didsheeat/shared';
import { Router } from 'express';

import { signedIn } from '../auth/index.ts';
import { checkInstants } from '../instants.ts';
import type { Ports } from '../ports/index.ts';
import { parseAddress, parseBody, ReplyError } from '../reply-error.ts';
import { deleteWeighIn, listWeighInChanges, listWeighIns, saveWeighIn } from './weigh-ins.ts';

export function weighInRoutes(ports: Pick<Ports, 'database' | 'clock'>): Router {
  const { database, clock } = ports;
  const router = Router();

  router.get(
    '/weigh-ins',
    signedIn(ports, ({ household_id }, request, response) => {
      const range = parseAddress(entryRangeQuerySchema, request.query);
      const reply: WeighInList = { weigh_ins: listWeighIns(database, household_id, range) };
      response.json(reply);
    }),
  );

  router.get(
    '/weigh-ins/changes',
    signedIn(ports, ({ household_id }, request, response) => {
      const { since } = parseAddress(entryChangesQuerySchema, request.query);
      response.json(listWeighInChanges(database, household_id, since));
    }),
  );

  router.put(
    '/weigh-ins/:id',
    signedIn(ports, (caregiver, request, response) => {
      const { id } = parseAddress(idPathSchema, request.params);
      const weigh_in = parseBody(weighInWriteSchema, request.body);
      checkInstants(clock, weigh_in.occurred_at_ms, weigh_in.updated_at_ms);
      response.json(database.transaction(() => saveWeighIn(database, caregiver, id, weigh_in)));
    }),
  );

  router.delete(
    '/weigh-ins/:id',
    signedIn(ports, ({ household_id }, request, response) => {
      const { id } = parseAddress(idPathSchema, request.params);
      const { updated_at_ms } = parseAddress(entryDeletionQuerySchema, request.query);
      checkInstants(clock, updated_at_ms);
      const weigh_in = deleteWeighIn(database, household_id, { id, updated_at_ms });
      if (!weigh_in) throw new ReplyError(404, 'That weigh-in is not in your household.');
      response.json(weigh_in);
    }),
  );

  return router;
}
