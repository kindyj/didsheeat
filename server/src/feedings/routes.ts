import {
  breastTimerStopSchema,
  breastTimerWriteSchema,
  entryChangesQuerySchema,
  entryDeletionQuerySchema,
  entryRangeQuerySchema,
  feedingScheduleWriteSchema,
  feedingWriteSchema,
  fortifiedRecipeWriteSchema,
  idPathSchema,
  type BreastTimerList,
  type FeedingList,
  type FeedingScheduleList,
} from '@didsheeat/shared';
import { Router } from 'express';

import { signedIn } from '../auth/index.ts';
import { checkInstants } from '../instants.ts';
import type { Ports } from '../ports/index.ts';
import { parseAddress, parseBody, ReplyError } from '../reply-error.ts';
import { listBreastTimers, saveBreastTimer, stopBreastTimer } from './breast-timers.ts';
import { readFortifiedRecipe, saveFortifiedRecipe } from './fortified-recipes.ts';
import { listFeedingSchedules, saveFeedingSchedule } from './feeding-schedules.ts';
import { deleteFeeding, listFeedingChanges, listFeedings, saveFeeding } from './feedings.ts';

export function feedingRoutes(ports: Pick<Ports, 'database' | 'clock'>): Router {
  const { database, clock } = ports;
  const router = Router();

  router.get(
    '/feedings',
    signedIn(ports, ({ household_id }, request, response) => {
      const range = parseAddress(entryRangeQuerySchema, request.query);
      const reply: FeedingList = { feedings: listFeedings(database, household_id, range) };
      response.json(reply);
    }),
  );

  router.get(
    '/feedings/changes',
    signedIn(ports, ({ household_id }, request, response) => {
      const { since } = parseAddress(entryChangesQuerySchema, request.query);
      response.json(listFeedingChanges(database, household_id, since));
    }),
  );

  router.put(
    '/feedings/:id',
    signedIn(ports, (caregiver, request, response) => {
      const { id } = parseAddress(idPathSchema, request.params);
      const feeding = parseBody(feedingWriteSchema, request.body);
      checkInstants(clock, feeding.occurred_at_ms, feeding.updated_at_ms);
      response.json(database.transaction(() => saveFeeding(database, caregiver, id, feeding)));
    }),
  );

  router.delete(
    '/feedings/:id',
    signedIn(ports, ({ household_id }, request, response) => {
      const { id } = parseAddress(idPathSchema, request.params);
      const { updated_at_ms } = parseAddress(entryDeletionQuerySchema, request.query);
      checkInstants(clock, updated_at_ms);
      const feeding = deleteFeeding(database, household_id, { id, updated_at_ms });
      if (!feeding) throw new ReplyError(404, 'That feeding is not in your household.');
      response.json(feeding);
    }),
  );

  router.get(
    '/breast-timers',
    signedIn(ports, ({ household_id }, _request, response) => {
      const reply: BreastTimerList = { breast_timers: listBreastTimers(database, household_id) };
      response.json(reply);
    }),
  );

  router.put(
    '/breast-timers/:id',
    signedIn(ports, ({ household_id }, request, response) => {
      const { id } = parseAddress(idPathSchema, request.params);
      const timer = parseBody(breastTimerWriteSchema, request.body);
      checkInstants(clock, timer.started_at_ms, timer.updated_at_ms);
      response.json(saveBreastTimer(database, household_id, id, timer));
    }),
  );

  router.put(
    '/breast-timers/:id/stop',
    signedIn(ports, (caregiver, request, response) => {
      const { id } = parseAddress(idPathSchema, request.params);
      const { stopped_at_ms } = parseBody(breastTimerStopSchema, request.body);
      checkInstants(clock, stopped_at_ms);
      const feeding = stopBreastTimer(database, caregiver, { id, stopped_at_ms });
      if (!feeding) throw new ReplyError(404, 'That timer is not in your household.');
      response.json(feeding);
    }),
  );

  router.get(
    '/feeding-schedules',
    signedIn(ports, ({ household_id }, _request, response) => {
      const feeding_schedules = listFeedingSchedules(database, household_id);
      const reply: FeedingScheduleList = { feeding_schedules };
      response.json(reply);
    }),
  );

  router.put(
    '/feeding-schedules/:id',
    signedIn(ports, ({ household_id }, request, response) => {
      const { id: baby_id } = parseAddress(idPathSchema, request.params);
      const schedule = parseBody(feedingScheduleWriteSchema, request.body);
      checkInstants(clock, schedule.set_at_ms, schedule.updated_at_ms);
      response.json(saveFeedingSchedule(database, household_id, baby_id, schedule));
    }),
  );

  router.get(
    '/fortified-recipe',
    signedIn(ports, ({ household_id }, _request, response) => {
      response.json(readFortifiedRecipe(database, household_id));
    }),
  );

  router.put(
    '/fortified-recipe',
    signedIn(ports, ({ household_id }, request, response) => {
      const recipe = parseBody(fortifiedRecipeWriteSchema, request.body);
      checkInstants(clock, recipe.updated_at_ms);
      response.json(saveFortifiedRecipe(database, household_id, recipe));
    }),
  );

  return router;
}
