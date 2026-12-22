import {
  entryChangesQuerySchema,
  entryDeletionQuerySchema,
  householdRangeQuerySchema,
  idPathSchema,
  pumpingTimerStopSchema,
  pumpingTimerWriteSchema,
  pumpingWriteSchema,
  type PumpingList,
  type PumpingTimerList,
} from '@didsheeat/shared';
import { Router } from 'express';

import { signedIn } from '../auth/index.ts';
import { checkInstants } from '../instants.ts';
import type { Ports } from '../ports/index.ts';
import { parseAddress, parseBody, ReplyError } from '../reply-error.ts';
import { listPumpingTimers, savePumpingTimer, stopPumpingTimer } from './pumping-timers.ts';
import { deletePumping, listPumpingChanges, listPumpings, savePumping } from './pumpings.ts';

export function pumpingRoutes(ports: Pick<Ports, 'database' | 'clock'>): Router {
  const { database, clock } = ports;
  const router = Router();

  router.get(
    '/pumpings',
    signedIn(ports, ({ household_id }, request, response) => {
      const range = parseAddress(householdRangeQuerySchema, request.query);
      const reply: PumpingList = { pumpings: listPumpings(database, household_id, range) };
      response.json(reply);
    }),
  );

  router.get(
    '/pumpings/changes',
    signedIn(ports, ({ household_id }, request, response) => {
      const { since } = parseAddress(entryChangesQuerySchema, request.query);
      response.json(listPumpingChanges(database, household_id, since));
    }),
  );

  router.put(
    '/pumpings/:id',
    signedIn(ports, (caregiver, request, response) => {
      const { id } = parseAddress(idPathSchema, request.params);
      const pumping = parseBody(pumpingWriteSchema, request.body);
      checkInstants(clock, pumping.occurred_at_ms, pumping.updated_at_ms);
      response.json(database.transaction(() => savePumping(database, caregiver, id, pumping)));
    }),
  );

  router.delete(
    '/pumpings/:id',
    signedIn(ports, ({ household_id }, request, response) => {
      const { id } = parseAddress(idPathSchema, request.params);
      const { updated_at_ms } = parseAddress(entryDeletionQuerySchema, request.query);
      checkInstants(clock, updated_at_ms);
      const pumping = deletePumping(database, household_id, { id, updated_at_ms });
      if (!pumping) throw new ReplyError(404, 'That pumping is not in your household.');
      response.json(pumping);
    }),
  );

  router.get(
    '/pumping-timers',
    signedIn(ports, ({ household_id }, _request, response) => {
      const reply: PumpingTimerList = { pumping_timers: listPumpingTimers(database, household_id) };
      response.json(reply);
    }),
  );

  router.put(
    '/pumping-timers/:id',
    signedIn(ports, ({ household_id }, request, response) => {
      const { id } = parseAddress(idPathSchema, request.params);
      const timer = parseBody(pumpingTimerWriteSchema, request.body);
      checkInstants(clock, timer.started_at_ms, timer.updated_at_ms);
      response.json(savePumpingTimer(database, household_id, id, timer));
    }),
  );

  router.put(
    '/pumping-timers/:id/stop',
    signedIn(ports, (caregiver, request, response) => {
      const { id } = parseAddress(idPathSchema, request.params);
      const { stopped_at_ms } = parseBody(pumpingTimerStopSchema, request.body);
      checkInstants(clock, stopped_at_ms);
      const pumping = stopPumpingTimer(database, caregiver, { id, stopped_at_ms });
      if (!pumping) throw new ReplyError(404, 'That timer is not in your household.');
      response.json(pumping);
    }),
  );

  return router;
}
