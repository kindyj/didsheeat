import { randomUUID } from 'node:crypto';

import type { Household } from '@didsheeat/shared';
import { z } from 'zod';

import type { Database } from '../ports/index.ts';

interface CaregiverInHousehold {
  id: string;
  household_id: string;
  email: string;
}

const NEW_HOUSEHOLD_DISPLAY_UNITS: Household['display_units'] = 'us';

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

/**
 * Puts a caregiver in another household. Invitations they sent from the old one end, as do any to
 * return to it, and it is deleted if it is now empty. Call it inside a transaction.
 */
export function moveCaregiver(
  database: Database,
  { id, household_id: old_household_id, email }: CaregiverInHousehold,
  { household_id, now_ms }: { household_id: string; now_ms: number },
): void {
  database.run(
    'DELETE FROM invitations WHERE household_id = ? AND (invited_by_caregiver_id = ? OR email = ?)',
    ...[old_household_id, id, email],
  );
  database.run(
    'UPDATE caregivers SET household_id = ?, joined_at_ms = ? WHERE id = ? AND household_id = ?',
    ...[household_id, now_ms, id, old_household_id],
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
