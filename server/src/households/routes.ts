import {
  acceptInvitationRequestSchema,
  displayUnitsSchema,
  householdChangeSchema,
  invitationRequestSchema,
  type Household,
} from '@didsheeat/shared';
import { Router } from 'express';
import { z } from 'zod';

import { signedIn, type CountAttempt, type SignedInCaregiver } from '../auth/index.ts';
import type { Database, Ports } from '../ports/index.ts';
import { parseBody, ReplyError } from '../reply-error.ts';
import { acceptInvitation, sendInvitation } from './invitations.ts';
import { createHousehold, listCaregivers, moveCaregiver } from './membership.ts';

interface HouseholdOptions extends Ports {
  public_url: string;
  countAttempt: CountAttempt;
}

export function householdRoutes(options: HouseholdOptions): Router {
  const { database, clock, countAttempt } = options;
  const router = Router();

  router.get(
    '/household',
    signedIn(options, (caregiver, _request, response) => {
      response.json(readHousehold(database, caregiver));
    }),
  );

  router.patch(
    '/household',
    signedIn(options, (caregiver, request, response) => {
      const { display_units } = parseBody(householdChangeSchema, request.body);
      database.run(
        'UPDATE households SET display_units = ? WHERE id = ?',
        ...[display_units, caregiver.household_id],
      );
      response.json(readHousehold(database, caregiver));
    }),
  );

  router.post(
    '/household/invitations',
    signedIn(options, async (caregiver, request, response) => {
      const { email } = parseBody(invitationRequestSchema, request.body);
      countAttempt('invitation', request);
      await sendInvitation(options, caregiver, email);
      response.status(204).end();
    }),
  );

  router.post(
    '/invitations/accept',
    signedIn(options, (caregiver, request, response) => {
      const accepting = parseBody(acceptInvitationRequestSchema, request.body);
      const now_ms = clock.now().getTime();
      const household_id = acceptInvitation(database, caregiver, { ...accepting, now_ms });
      response.json(readHousehold(database, { ...caregiver, household_id }));
    }),
  );

  router.post(
    '/household/leave',
    signedIn(options, (caregiver, _request, response) => {
      if (listCaregivers(database, caregiver.household_id).length === 1) {
        throw new ReplyError(409, 'Nobody else is in your household, so there is none to leave.');
      }
      const household_id = moveToFreshHousehold(options, caregiver);
      response.json(readHousehold(database, { ...caregiver, household_id }));
    }),
  );

  router.delete(
    '/household/caregivers/:caregiver_id',
    signedIn(options, (caregiver, request, response) => {
      const { household_id } = caregiver;
      const caregivers = listCaregivers(database, household_id);
      const leaving = caregivers.find(({ id }) => id === request.params.caregiver_id);
      if (!leaving) throw new ReplyError(404, 'That person is not in your household.');
      if (caregivers[0]?.id !== caregiver.id) {
        throw new ReplyError(403, 'Only the longest-standing caregiver can remove others.');
      }
      if (leaving.id === caregiver.id) {
        throw new ReplyError(409, 'You cannot remove yourself. Leave the household instead.');
      }
      moveToFreshHousehold(options, { ...leaving, household_id });
      response.status(204).end();
    }),
  );

  return router;
}

function moveToFreshHousehold(
  { database, clock }: Pick<Ports, 'database' | 'clock'>,
  caregiver: SignedInCaregiver,
): string {
  const now_ms = clock.now().getTime();
  return database.transaction(() => {
    const household_id = createHousehold(database, now_ms);
    moveCaregiver(database, caregiver, { household_id, now_ms });
    return household_id;
  });
}

const householdRowSchema = z.object({ id: z.string(), display_units: displayUnitsSchema });

function readHousehold(database: Database, caregiver: SignedInCaregiver): Household {
  const row = database.get(
    'SELECT id, display_units FROM households WHERE id = ?',
    caregiver.household_id,
  );
  return {
    ...householdRowSchema.parse(row),
    caregivers: listCaregivers(database, caregiver.household_id),
    signed_in_caregiver_id: caregiver.id,
  };
}
