import { randomUUID } from 'node:crypto';

import type { Household } from '@didsheeat/shared';
import { z } from 'zod';

import type { Database } from '../ports/index.ts';
import { ReplyError } from '../reply-error.ts';
import { requireHandedOver, requireOwner } from './ownership.ts';

interface CaregiverInHousehold {
  id: string;
  household_id: string;
  email: string;
}

const NEW_HOUSEHOLD_DISPLAY_UNITS: Household['display_units'] = 'metric';

const caregiverRowsSchema = z.array(
  z.object({ id: z.string(), email: z.string(), joined_at_ms: z.int() }),
);

export function createHousehold(database: Database, now_ms: number): string {
  const id = randomUUID();
  database.run(
    'INSERT INTO households (id, display_units, created_at_ms) VALUES (?, ?, ?)',
    ...[id, NEW_HOUSEHOLD_DISPLAY_UNITS, now_ms],
  );
  return id;
}

/** The household's caregivers, the longest-standing first. */
export function listCaregivers(database: Database, household_id: string) {
  const rows = database.all(
    `SELECT id, email, joined_at_ms FROM caregivers WHERE household_id = ?
     ORDER BY joined_at_ms, id`,
    household_id,
  );
  return caregiverRowsSchema.parse(rows);
}

/** Moves a caregiver into a fresh household, unless they are alone in theirs. Answers with its id. */
export function leaveHousehold(
  database: Database,
  caregiver: CaregiverInHousehold,
  now_ms: number,
): string {
  return database.transaction(() => {
    if (listCaregivers(database, caregiver.household_id).length === 1) {
      throw new ReplyError(409, 'Nobody else is in your household, so there is none to leave.');
    }
    return moveToFreshHousehold(database, caregiver, now_ms);
  });
}

/** Moves another caregiver of the owner's household into a fresh one. */
export function removeCaregiver(
  database: Database,
  owner: CaregiverInHousehold,
  { caregiver_id, now_ms }: { caregiver_id: string; now_ms: number },
): void {
  const { household_id } = owner;
  database.transaction(() => {
    requireOwner(database, owner, 'Only the owner of the household can remove others.');
    const leaving = listCaregivers(database, household_id).find(({ id }) => id === caregiver_id);
    if (!leaving) throw new ReplyError(404, 'That person is not in your household.');
    if (leaving.id === owner.id) {
      throw new ReplyError(409, 'You cannot remove yourself. Leave the household instead.');
    }
    moveToFreshHousehold(database, { ...leaving, household_id }, now_ms);
  });
}

function moveToFreshHousehold(
  database: Database,
  caregiver: CaregiverInHousehold,
  now_ms: number,
): string {
  const household_id = createHousehold(database, now_ms);
  moveCaregiver(database, caregiver, { household_id, now_ms });
  return household_id;
}

/**
 * Puts a caregiver in another household, as its owner if nobody else is in it. Refuses an owner who
 * has not handed the old one over. Invitations they sent from the old one end, as do any to
 * return to it, and it is deleted if it is now empty. Call it inside a transaction.
 */
export function moveCaregiver(
  database: Database,
  { id, household_id: old_household_id, email }: CaregiverInHousehold,
  { household_id, now_ms }: { household_id: string; now_ms: number },
): void {
  requireHandedOver(database, id);
  database.run(
    'DELETE FROM invitations WHERE household_id = ? AND (invited_by_caregiver_id = ? OR email = ?)',
    ...[old_household_id, id, email],
  );
  database.run(
    `UPDATE caregivers SET household_id = ?, joined_at_ms = ?,
       is_owner = NOT EXISTS (SELECT 1 FROM caregivers WHERE household_id = ?)
     WHERE id = ?`,
    ...[household_id, now_ms, household_id, id],
  );
  deleteHouseholdIfEmpty(database, old_household_id);
}

/** Deletes a household nobody can reach any more. What it recorded cascades. */
export function deleteHouseholdIfEmpty(database: Database, household_id: string): void {
  database.run(
    `DELETE FROM households WHERE id = ?
     AND NOT EXISTS (SELECT 1 FROM caregivers WHERE household_id = households.id)`,
    household_id,
  );
}
