import { z } from 'zod';

import type { Database, Ports } from '../ports/index.ts';
import { ReplyError } from '../reply-error.ts';
import { findCredentials } from './caregivers.ts';
import { hashPassword } from './passwords.ts';
import { createToken, hashToken } from './tokens.ts';

const resetRowSchema = z.object({ caregiver_id: z.string() });

/** Mails a link if a caregiver has the address. The caller answers before calling it. */
export async function sendPasswordReset(
  { database, clock, mail, public_url }: Ports & { public_url: string },
  email: string,
): Promise<void> {
  const caregiver = findCredentials(database, email);
  if (!caregiver) return;

  const now_ms = clock.now().getTime();
  const { token, token_hash, expires_at_ms } = createToken('password_reset', now_ms);
  database.run('DELETE FROM password_resets WHERE expires_at_ms <= ?', now_ms);
  database.run(
    'INSERT INTO password_resets (token_hash, caregiver_id, expires_at_ms) VALUES (?, ?, ?)',
    ...[token_hash, caregiver.id, expires_at_ms],
  );
  await mail.send({
    to: email,
    subject: 'Choose a new password for Did She Eat',
    text: `Open this link to choose a new password for Did She Eat. It works once, for one hour.

${public_url}/reset-password#token=${token}

If you did not ask for it, there is nothing to do. Your password has not changed.
`,
  });
}

/**
 * Sets the password, and signs the caregiver out everywhere. Whoever opened the link holds the
 * mailbox now, so a Google account added before that has to earn its place again.
 */
export async function resetPassword(
  { database, clock }: Pick<Ports, 'database' | 'clock'>,
  token: string,
  password: string,
): Promise<void> {
  const token_hash = hashToken(token);
  // Checked before the slow hash, and again by the write below, since the link works once.
  findCaregiverId(database, token_hash, clock.now().getTime());
  const password_hash = await hashPassword(password);

  database.transaction(() => {
    const caregiver_id = findCaregiverId(database, token_hash, clock.now().getTime());
    database.run(
      'UPDATE caregivers SET password_hash = ? WHERE id = ?',
      password_hash,
      caregiver_id,
    );
    database.run('DELETE FROM password_resets WHERE caregiver_id = ?', caregiver_id);
    database.run('DELETE FROM google_identities WHERE caregiver_id = ?', caregiver_id);
    database.run('DELETE FROM sessions WHERE caregiver_id = ?', caregiver_id);
  });
}

function findCaregiverId(database: Database, token_hash: string, now_ms: number): string {
  const row = database.get(
    'SELECT caregiver_id FROM password_resets WHERE token_hash = ? AND expires_at_ms > ?',
    ...[token_hash, now_ms],
  );
  if (!row) throw new ReplyError(400, 'This link has expired or was already used.');
  return resetRowSchema.parse(row).caregiver_id;
}
