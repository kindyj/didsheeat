import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import { createHousehold } from '../households/index.ts';
import type { Database } from '../ports/index.ts';

const credentialsRowSchema = z.object({ id: z.string(), password_hash: z.string() });

export function findCredentials(database: Database, email: string) {
  const row = database.get('SELECT id, password_hash FROM caregivers WHERE email = ?', email);
  return row && credentialsRowSchema.parse(row);
}

/** Creates a caregiver in a new household, which they own. */
export function createCaregiver(
  database: Database,
  { email, password_hash, now_ms }: { email: string; password_hash: string; now_ms: number },
) {
  const id = randomUUID();
  const household_id = createHousehold(database, now_ms);
  database.run(
    `INSERT INTO caregivers (id, household_id, email, password_hash, joined_at_ms, is_owner)
     VALUES (?, ?, ?, ?, ?, 1)`,
    ...[id, household_id, email, password_hash, now_ms],
  );
  return { id, household_id };
}
