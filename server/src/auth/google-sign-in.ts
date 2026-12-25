import { GOOGLE_RETURN_PATH, type GoogleSignInRequest, type SessionReply } from '@didsheeat/shared';

import type { AfterAnswer } from '../after-answer.ts';
import type { Google, Ports } from '../ports/index.ts';
import { ReplyError } from '../reply-error.ts';
import { findOrAddGoogleCaregiver } from './google-accounts.ts';
import { readIdToken, RefusedIdToken } from './google-id-token.ts';
import { sendJoinNotice } from './google-join-notice.ts';
import { googleKeys } from './google-keys.ts';
import { startSession } from './sessions.ts';

interface GoogleSignInOptions extends Pick<Ports, 'database' | 'clock' | 'mail'> {
  google: Google;
  public_url: string;
  log_error: (error: unknown) => void;
  after_answer: AfterAnswer;
}

/** Signs in whoever Google says the browser belongs to. See docs/decisions/0004-sign-in-with-google.md. */
export function googleSignIn({
  database,
  clock,
  mail,
  google,
  public_url,
  log_error,
  after_answer,
}: GoogleSignInOptions) {
  const findKey = googleKeys({ google, clock });
  const redirect_uri = `${public_url}${GOOGLE_RETURN_PATH}`;

  async function readClaims({ code, code_verifier, nonce }: GoogleSignInRequest) {
    const id_token = await google.exchangeCode({ code, code_verifier, redirect_uri });
    if (id_token === undefined) return undefined;
    const { client_id } = google;
    try {
      return await readIdToken(id_token, { client_id, nonce, findKey, clock });
    } catch (error) {
      if (!(error instanceof RefusedIdToken)) throw error;
      log_error(error);
      return undefined;
    }
  }

  return async (sent: GoogleSignInRequest): Promise<SessionReply> => {
    const claims = await readClaims(sent);
    if (!claims) throw new ReplyError(401, 'Signing in with Google did not work. Try again.');
    const now_ms = clock.now().getTime();
    const { session, has_joined_account } = database.transaction(() => {
      const found = findOrAddGoogleCaregiver(database, claims, now_ms);
      const { caregiver_id, has_joined_account } = found;
      return { session: startSession(database, { caregiver_id, now_ms }), has_joined_account };
    });
    // Not waited for: the join stands, and the caregiver is signed in, whatever becomes of the mail.
    if (has_joined_account) after_answer.run(sendJoinNotice(mail, claims.email));
    return session;
  };
}
