import {
  diaperWriteSchema,
  entryChangesQuerySchema,
  entryDeletionQuerySchema,
  entryRangeQuerySchema,
  idPathSchema,
  type DiaperList,
} from '@didsheeat/shared';
import { Router } from 'express';

import { signedIn } from '../auth/index.ts';
import { checkInstants } from '../instants.ts';
import type { Ports } from '../ports/index.ts';
import { parseAddress, parseBody, ReplyError } from '../reply-error.ts';
import { deleteDiaper, listDiaperChanges, listDiapers, saveDiaper } from './diapers.ts';

export function diaperRoutes(ports: Pick<Ports, 'database' | 'clock'>): Router {
  const { database, clock } = ports;
  const router = Router();

  router.get(
    '/diapers',
    signedIn(ports, ({ household_id }, request, response) => {
      const range = parseAddress(entryRangeQuerySchema, request.query);
      const reply: DiaperList = { diapers: listDiapers(database, household_id, range) };
      response.json(reply);
    }),
  );

  router.get(
    '/diapers/changes',
    signedIn(ports, ({ household_id }, request, response) => {
      const { since } = parseAddress(entryChangesQuerySchema, request.query);
      response.json(listDiaperChanges(database, household_id, since));
    }),
  );

  router.put(
    '/diapers/:id',
    signedIn(ports, (caregiver, request, response) => {
      const { id } = parseAddress(idPathSchema, request.params);
      const diaper = parseBody(diaperWriteSchema, request.body);
      checkInstants(clock, diaper.occurred_at_ms, diaper.updated_at_ms);
      response.json(database.transaction(() => saveDiaper(database, caregiver, id, diaper)));
    }),
  );

  router.delete(
    '/diapers/:id',
    signedIn(ports, ({ household_id }, request, response) => {
      const { id } = parseAddress(idPathSchema, request.params);
      const { updated_at_ms } = parseAddress(entryDeletionQuerySchema, request.query);
      checkInstants(clock, updated_at_ms);
      const diaper = deleteDiaper(database, household_id, { id, updated_at_ms });
      if (!diaper) throw new ReplyError(404, 'That diaper is not in your household.');
      response.json(diaper);
    }),
  );

  return router;
}
