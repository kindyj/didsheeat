import { z } from 'zod';

import type { Database, Ports } from '../ports/index.ts';
import { ReplyError } from '../reply-error.ts';
import { createCaregiver, findCredentials } from './caregivers.ts';
import { hashPassword } from './passwords.ts';
import { createToken, hashToken } from './tokens.ts';

const signUpRowSchema = z.object({ email: z.string(), password_hash: z.string() });

/**
 * Keeps the sign-up until its link is opened: only then is there a caregiver. An address that has
 * one already gets mail saying so, and the same answer here.
 */
export async function signUp(
  { database, clock, mail, public_url }: Ports & { public_url: string },
  { email, password }: { email: string; password: string },
): Promise<void> {
  const password_hash = await hashPassword(password);

  // Kept for a taken address too, so that both take as long. That one's token goes to nobody.
  const now_ms = clock.now().getTime();
  const { token, token_hash, expires_at_ms } = createToken('sign_up', now_ms);
  database.run('DELETE FROM sign_ups WHERE expires_at_ms <= ?', now_ms);
  database.run(
    `INSERT INTO sign_ups (token_hash, email, password_hash, expires_at_ms)
     VALUES (?, ?, ?, ?)`,
    ...[token_hash, email, password_hash, expires_at_ms],
  );

  if (findCredentials(database, email)) {
    await mail.send({
      to: email,
      subject: 'You already have a Did She Eat account',
      text: `Somebody signed up for Did She Eat with this address, but you already have an account.

Sign in, or choose a new password if you have forgotten yours: ${public_url}

If it was not you, there is nothing to do. Nothing has changed.
`,
    });
    return;
  }

  await mail.send({
    to: email,
    subject: 'Confirm your email address for Did She Eat',
    text: `Open this link to finish signing up for Did She Eat. It works once, for 24 hours.

${public_url}/confirm-email#token=${token}

If you did not sign up, do not open it. No account is made without it.
`,
  });
}

/** Turns a sign-up into a caregiver, and drops any other sign-up with the same address. */
export function confirmSignUp(database: Database, token: string, now_ms: number): void {
  database.transaction(() => {
    const row = database.get(
      `DELETE FROM sign_ups WHERE token_hash = ? AND expires_at_ms > ?
       RETURNING email, password_hash`,
      ...[hashToken(token), now_ms],
    );
    const sign_up = row && signUpRowSchema.parse(row);
    if (!sign_up || findCredentials(database, sign_up.email)) {
      throw new ReplyError(400, 'This link has expired or was already used.');
    }
    createCaregiver(database, { ...sign_up, now_ms });
    database.run('DELETE FROM sign_ups WHERE email = ?', sign_up.email);
  });
}
