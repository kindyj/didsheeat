import { deleteHouseholdIfEmpty, requireHandedOver } from '../households/index.ts';
import type { Database } from '../ports/index.ts';
import type { SignedInCaregiver } from './sessions.ts';

/** Deletes a caregiver, and with the last one the household and everything in it. */
export function deleteAccount(database: Database, caregiver: SignedInCaregiver): void {
  const { id, household_id, email } = caregiver;
  database.transaction(() => {
    requireHandedOver(database, id);
    database.run('DELETE FROM caregivers WHERE id = ?', id);
    deleteHouseholdIfEmpty(database, household_id);
    // These hold the address without belonging to the caregiver.
    database.run('DELETE FROM invitations WHERE email = ?', email);
    database.run('DELETE FROM sign_ups WHERE email = ?', email);
  });
}
