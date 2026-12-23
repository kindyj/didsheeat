import { z } from 'zod';

import type { Database } from '../ports/index.ts';
import { ReplyError } from '../reply-error.ts';
import { createCaregiver, findCredentials } from './caregivers.ts';
import type { GoogleClaims } from './google-id-token.ts';
import { hashWithNoPassword } from './passwords.ts';

type GoogleAccount = Pick<GoogleClaims, 'sub' | 'email' | 'hd'>;

const identityRowSchema = z.object({ caregiver_id: z.string() });

/**
 * The caregiver a Google account signs in: the one it already belongs to, or the one with its
 * address, or a new one. Joining the one with its address ends that account's password and every
 * session of it. Call it inside a transaction.
 */
export function findOrAddGoogleCaregiver(
  database: Database,
  account: GoogleAccount,
  now_ms: number,
): { caregiver_id: string; has_joined_account: boolean } {
  const { sub, email } = account;
  const row = database.get(
    'SELECT caregiver_id FROM google_identities WHERE google_account_id = ?',
    sub,
  );
  if (row) return { ...identityRowSchema.parse(row), has_joined_account: false };

  const existing = findCredentials(database, email);
  if (existing && !canJoin(database, existing.id, account)) {
    throw new ReplyError(
      409,
      'This email address already has an account. Sign in with your password, or choose a new one if you have forgotten it.',
    );
  }
  if (existing) endPasswordAndSessions(database, existing.id);
  const { id } =
    existing ?? createCaregiver(database, { email, password_hash: hashWithNoPassword(), now_ms });
  database.run(
    'INSERT INTO google_identities (google_account_id, caregiver_id) VALUES (?, ?)',
    ...[sub, id],
  );
  // The address now has its caregiver, so a link mailed for it earlier must not work later.
  database.run('DELETE FROM sign_ups WHERE email = ?', email);
  return { caregiver_id: id, has_joined_account: existing !== undefined };
}

/** Leaves an account as one made with Google is: a reset by mail can give it a password. */
function endPasswordAndSessions(database: Database, caregiver_id: string): void {
  database.run(
    'UPDATE caregivers SET password_hash = ? WHERE id = ?',
    ...[hashWithNoPassword(), caregiver_id],
  );
  database.run('DELETE FROM sessions WHERE caregiver_id = ?', caregiver_id);
}

/**
 * Whether a Google account may join a caregiver who has its address: when Google runs the mailbox,
 * at Gmail or in the Workspace that `hd` names, and no other Google account has joined already. Per
 * https://developers.google.com/identity/gsi/web/guides/verify-google-id-token, read 2026-12-22.
 */
function canJoin(database: Database, caregiver_id: string, { email, hd }: GoogleAccount): boolean {
  const is_mailbox_at_google = email.endsWith('@gmail.com') || hd !== undefined;
  const other_identity = database.get(
    'SELECT caregiver_id FROM google_identities WHERE caregiver_id = ?',
    caregiver_id,
  );
  return is_mailbox_at_google && !other_identity;
}
