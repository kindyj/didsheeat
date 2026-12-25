// Lists the caregivers of each household, and changes them as the app does. For the owner of the
// site, after a restore: docs/hosting.md says when.
//   node server/src/household-caregivers.js <database file> list
//   node server/src/household-caregivers.js <database file> remove|delete-account|make-owner <id>
import { existsSync } from 'node:fs';
import { parseArgs } from 'node:util';

import { z } from 'zod';

import { deleteAccount } from './auth/account.ts';
import { listCaregivers, removeCaregiver } from './households/membership.ts';
import { handOver } from './households/ownership.ts';
import type { Database } from './ports/index.ts';
import { openSqliteDatabase } from './ports/sqlite-database.ts';
import { systemClock } from './ports/system-clock.ts';
import { printable, reasonOf } from './reason-of.ts';

const USAGE =
  'Usage: household-caregivers <database file> list | remove <id> | delete-account <id> | make-owner <id>';

const householdRowsSchema = z.array(z.object({ id: z.string(), owner_id: z.string().nullable() }));
const caregiverRowSchema = z.object({
  id: z.string(),
  household_id: z.string(),
  email: z.string(),
});

try {
  const { positionals } = parseArgs({ allowPositionals: true });
  const [database_path, action, caregiver_id, ...others] = positionals;
  if (database_path === undefined || others.length > 0) throw new Error(USAGE);
  if ((action === 'list') !== (caregiver_id === undefined)) throw new Error(USAGE);
  if (!existsSync(database_path)) throw new Error(`There is no file at ${database_path}.`);

  const database = openSqliteDatabase(database_path);
  try {
    if (caregiver_id === undefined) list(database);
    else change(database, action, caregiver_id);
  } finally {
    database.close();
  }
} catch (error) {
  console.error('NOTHING WAS CHANGED:', reasonOf(error));
  process.exitCode = 1;
}

function list(database: Database): void {
  const households = householdRowsSchema.parse(
    database.all(
      `SELECT id, (SELECT id FROM caregivers WHERE household_id = households.id AND is_owner = 1)
         AS owner_id
       FROM households ORDER BY created_at_ms, id`,
    ),
  );
  for (const { id: household_id, owner_id } of households) {
    console.log(`Household ${printable(household_id)}`);
    for (const { id, email, joined_at_ms } of listCaregivers(database, household_id)) {
      const joined = new Date(joined_at_ms).toISOString().slice(0, 16).replace('T', ' ');
      const role = id === owner_id ? '  owner' : '';
      console.log(`  ${printable(id)}  joined ${joined} UTC  ${printable(email)}${role}`);
    }
  }
  console.log(`ALL ${households.length} HOUSEHOLDS LISTED`);
}

/** By the same functions as the app's own requests, which refuse what they refuse there. */
function change(database: Database, action: string | undefined, caregiver_id: string): void {
  const caregiver = findCaregiver(database, 'id = ?', caregiver_id);
  if (action === 'delete-account') {
    deleteAccount(database, caregiver);
    console.log(`ACCOUNT DELETED: ${caregiver_id}`);
    return;
  }
  const owner = findCaregiver(
    database,
    'household_id = ? AND is_owner = 1',
    caregiver.household_id,
  );
  if (action === 'remove') {
    removeCaregiver(database, owner, { caregiver_id, now_ms: systemClock.now().getTime() });
    console.log(`REMOVED FROM THE HOUSEHOLD: ${caregiver_id}`);
  } else if (action === 'make-owner') {
    handOver(database, owner, caregiver_id);
    console.log(`NOW THE OWNER: ${caregiver_id}`);
  } else {
    throw new Error(USAGE);
  }
}

function findCaregiver(
  database: Database,
  condition: 'id = ?' | 'household_id = ? AND is_owner = 1',
  value: string,
) {
  const row = database.get(
    `SELECT id, household_id, email FROM caregivers WHERE ${condition}`,
    value,
  );
  if (!row) throw new Error('There is no such caregiver.');
  return caregiverRowSchema.parse(row);
}
