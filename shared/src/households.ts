import { z } from 'zod';

import { emailSchema } from './auth.ts';

export const displayUnitsSchema = z.enum(['metric', 'us']);

/** What `GET /api/household` answers, and every route that changes which household that is. */
export const householdSchema = z.object({
  id: z.uuid(),
  display_units: displayUnitsSchema,
  /** The longest-standing first. */
  caregivers: z.array(z.object({ id: z.uuid(), email: z.string(), joined_at_ms: z.int() })),
  /** The one of them who invites and removes people. */
  owner_caregiver_id: z.uuid(),
  signed_in_caregiver_id: z.uuid(),
});

/** `PATCH /api/household` */
export const householdChangeSchema = z.object({ display_units: displayUnitsSchema });

/** `PUT /api/household/owner`: the owner names the next one, who is in the household already. */
export const ownerChangeSchema = z.object({ caregiver_id: z.uuid() });

/** `POST /api/household/invitations` */
export const invitationRequestSchema = z.object({ email: emailSchema });

/** `POST /api/invitations/accept` */
export const acceptInvitationRequestSchema = z.object({
  token: z.string().min(1).max(100),
  /** Needed when the caregiver is the last one in the household they would leave. */
  is_household_deletion_confirmed: z.boolean().default(false),
});

export type Household = z.infer<typeof householdSchema>;
export type AcceptInvitationRequest = z.infer<typeof acceptInvitationRequestSchema>;
