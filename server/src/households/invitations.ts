import { z } from 'zod';

import { createToken, hashToken, type SignedInCaregiver } from '../auth/index.ts';
import type { Database, Ports } from '../ports/index.ts';
import { ReplyError } from '../reply-error.ts';
import { listCaregivers, moveCaregiver } from './membership.ts';
import { requireOwner } from './ownership.ts';

const invitationRowSchema = z.object({ household_id: z.string(), email: z.string() });

export async function sendInvitation(
  { database, clock, mail, public_url }: Ports & { public_url: string },
  caregiver: SignedInCaregiver,
  email: string,
): Promise<void> {
  const { id, household_id } = caregiver;
  const now_ms = clock.now().getTime();
  const { token, token_hash, expires_at_ms } = createToken('invitation', now_ms);
  database.transaction(() => {
    requireOwner(database, caregiver, 'Only the owner of the household can invite people.');
    if (listCaregivers(database, household_id).some((other) => other.email === email)) {
      throw new ReplyError(409, 'That person is already in your household.');
    }
    database.run('DELETE FROM invitations WHERE expires_at_ms <= ?', now_ms);
    database.run(
      `INSERT INTO invitations
         (token_hash, household_id, invited_by_caregiver_id, email, expires_at_ms)
       VALUES (?, ?, ?, ?, ?)`,
      ...[token_hash, household_id, id, email, expires_at_ms],
    );
  });
  await mail.send({
    to: email,
    subject: 'You are invited to a household on Did She Eat',
    text: `${caregiver.email} invites you to track a baby together on Did She Eat.

Sign in, or sign up with this email address, then open this link. It works once, for 7 days.

${public_url}/accept-invitation#token=${token}

If you do not know them, there is nothing to do.
`,
  });
}

/** Moves the caregiver into the inviting household, and answers with its id. */
export function acceptInvitation(
  database: Database,
  caregiver: SignedInCaregiver,
  accepting: { token: string; is_household_deletion_confirmed: boolean; now_ms: number },
): string {
  const { token, is_household_deletion_confirmed, now_ms } = accepting;
  return database.transaction(() => {
    const row = database.get(
      'SELECT household_id, email FROM invitations WHERE token_hash = ? AND expires_at_ms > ?',
      ...[hashToken(token), now_ms],
    );
    if (!row) throw new ReplyError(400, 'This invitation has expired or was already used.');
    const { household_id, email } = invitationRowSchema.parse(row);
    if (email !== caregiver.email) {
      throw new ReplyError(403, 'This invitation was sent to another email address.');
    }

    if (household_id !== caregiver.household_id) {
      const is_last_caregiver = listCaregivers(database, caregiver.household_id).length === 1;
      if (is_last_caregiver && !is_household_deletion_confirmed) {
        throw new ReplyError(
          409,
          'Nobody else is in your current household. Joining this one deletes it and everything recorded in it.',
        );
      }
      moveCaregiver(database, caregiver, { household_id, now_ms });
    }
    database.run('DELETE FROM invitations WHERE token_hash = ?', hashToken(token));
    return household_id;
  });
}
