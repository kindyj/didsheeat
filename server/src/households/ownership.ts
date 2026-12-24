import type { Database } from '../ports/index.ts';
import { ReplyError } from '../reply-error.ts';

interface CaregiverInHousehold {
  id: string;
  household_id: string;
}

/**
 * Refuses a caregiver who is not the owner of the household at this moment. Call it inside the
 * transaction that makes the change.
 */
export function requireOwner(
  database: Database,
  { id, household_id }: CaregiverInHousehold,
  refusal: string,
): void {
  const owner = database.get(
    'SELECT id FROM caregivers WHERE id = ? AND household_id = ? AND is_owner = 1',
    ...[id, household_id],
  );
  if (!owner) throw new ReplyError(403, refusal);
}

/**
 * Refuses an owner who would go while others remain, which would leave them with no owner. Call it
 * inside the transaction in which a caregiver leaves the household, however they leave.
 */
export function requireHandedOver(database: Database, caregiver_id: string): void {
  const owner_of_others = database.get(
    `SELECT owner.id FROM caregivers AS owner
     JOIN caregivers AS other ON other.household_id = owner.household_id AND other.id <> owner.id
     WHERE owner.id = ? AND owner.is_owner = 1`,
    caregiver_id,
  );
  if (!owner_of_others) return;
  // Not 409: to somebody accepting an invitation, that asks to confirm deleting a household.
  throw new ReplyError(
    403,
    'You are the owner of a household with other people in it. Make another caregiver its owner first.',
  );
}

/** Makes another caregiver the owner. Only the owner's invitations stand, so the others end. */
export function handOver(
  database: Database,
  owner: CaregiverInHousehold,
  next_owner_id: string,
): void {
  const { id, household_id } = owner;
  database.transaction(() => {
    requireOwner(database, owner, 'Only the owner of the household can choose another owner.');
    database.run('UPDATE caregivers SET is_owner = 0 WHERE id = ?', id);
    const { changed_rows } = database.run(
      'UPDATE caregivers SET is_owner = 1 WHERE id = ? AND household_id = ?',
      ...[next_owner_id, household_id],
    );
    if (changed_rows === 0) throw new ReplyError(404, 'That person is not in your household.');
    database.run(
      'DELETE FROM invitations WHERE household_id = ? AND invited_by_caregiver_id <> ?',
      ...[household_id, next_owner_id],
    );
  });
}
