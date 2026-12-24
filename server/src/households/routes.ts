import {
  acceptInvitationRequestSchema,
  displayUnitsSchema,
  householdChangeSchema,
  invitationRequestSchema,
  ownerChangeSchema,
  type Household,
} from '@didsheeat/shared';
import { Router } from 'express';
import { z } from 'zod';

import { signedIn, type CountAttempt, type SignedInCaregiver } from '../auth/index.ts';
import type { Database, Ports } from '../ports/index.ts';
import { parseBody } from '../reply-error.ts';
import { acceptInvitation, sendInvitation } from './invitations.ts';
import { leaveHousehold, listCaregivers, removeCaregiver } from './membership.ts';
import { handOver } from './ownership.ts';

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
      const household_id = leaveHousehold(database, caregiver, clock.now().getTime());
      response.json(readHousehold(database, { ...caregiver, household_id }));
    }),
  );

  router.delete(
    '/household/caregivers/:caregiver_id',
    signedIn(options, (caregiver, request, response) => {
      const caregiver_id = String(request.params.caregiver_id);
      removeCaregiver(database, caregiver, { caregiver_id, now_ms: clock.now().getTime() });
      response.status(204).end();
    }),
  );

  router.put(
    '/household/owner',
    signedIn(options, (caregiver, request, response) => {
      const { caregiver_id } = parseBody(ownerChangeSchema, request.body);
      handOver(database, caregiver, caregiver_id);
      response.json(readHousehold(database, caregiver));
    }),
  );

  return router;
}

const householdRowSchema = z.object({
  id: z.string(),
  display_units: displayUnitsSchema,
  owner_caregiver_id: z.string(),
});

function readHousehold(database: Database, caregiver: SignedInCaregiver): Household {
  const row = database.get(
    `SELECT households.id, display_units, caregivers.id AS owner_caregiver_id
     FROM households JOIN caregivers ON household_id = households.id AND is_owner = 1
     WHERE households.id = ?`,
    caregiver.household_id,
  );
  return {
    ...householdRowSchema.parse(row),
    caregivers: listCaregivers(database, caregiver.household_id),
    signed_in_caregiver_id: caregiver.id,
  };
}
