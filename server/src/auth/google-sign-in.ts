import { GOOGLE_RETURN_PATH, type GoogleSignInRequest, type SessionReply } from '@didsheeat/shared';

import type { Google, Ports } from '../ports/index.ts';
import { ReplyError } from '../reply-error.ts';
import { findOrAddGoogleCaregiver } from './google-accounts.ts';
import { readIdToken, RefusedIdToken } from './google-id-token.ts';
import { googleKeys } from './google-keys.ts';
import { startSession } from './sessions.ts';

interface GoogleSignInOptions extends Pick<Ports, 'database' | 'clock'> {
  google: Google;
  public_url: string;
  log_error: (error: unknown) => void;
}

/** Signs in whoever Google says the browser belongs to. See docs/decisions/0004-sign-in-with-google.md. */
export function googleSignIn({
  database,
  clock,
  google,
  public_url,
  log_error,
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
    return database.transaction(() =>
      startSession(database, {
        caregiver_id: findOrAddGoogleCaregiver(database, claims, now_ms),
        now_ms,
      }),
    );
  };
}
