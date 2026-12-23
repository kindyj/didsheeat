import {
  GOOGLE_RETURN_PATH,
  googleSignInRequestSchema,
  type GoogleSignInRequest,
} from '@didsheeat/shared';

import type { Browser } from '@/browser';
import { ShownError } from '@/ui';

const GOOGLE_PAGE = 'https://accounts.google.com/o/oauth2/v2/auth';
const TRIP_KEY = 'trip_to_google';
const SECRET_BYTES = 32;

export const TRIP_NOT_FINISHED = 'Signing in with Google could not be finished. Try again.';
/** For an address that does not answer a trip this tab began. */
export const RETURN_NOT_VALID = 'That sign-in link has already been used or is not valid.';
const TRIP_CANCELLED = 'You did not sign in with Google. You can try again, or use your password.';

/**
 * Sends the browser to Google's page. The three secrets are new for each trip and stay in this tab
 * until it is back. See docs/decisions/0004-sign-in-with-google.md.
 */
export async function leaveForGoogle(browser: Browser, client_id: string): Promise<void> {
  const makeSecret = () => base64url(browser.randomBytes(SECRET_BYTES));
  const [state, nonce, code_verifier] = [makeSecret(), makeSecret(), makeSecret()];
  const query = new URLSearchParams({
    response_type: 'code',
    scope: 'openid email',
    client_id,
    redirect_uri: `${browser.origin}${GOOGLE_RETURN_PATH}`,
    state,
    nonce,
    code_challenge: base64url(await browser.sha256(code_verifier)),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });
  // A secret has no spaces in it.
  await browser.tab_storage.write(TRIP_KEY, [state, nonce, code_verifier].join(' '));
  browser.leaveFor(`${GOOGLE_PAGE}?${query}`);
}

/**
 * What to send the server, given the query Google sent the browser back with. It throws words for
 * the caregiver unless that answers the trip this tab began. A trip is forgotten here, however it
 * ended, so its secrets are used once at most.
 */
export async function finishTrip(
  { tab_storage }: Browser,
  query: URLSearchParams,
): Promise<GoogleSignInRequest> {
  const kept = await tab_storage.read(TRIP_KEY);
  await tab_storage.remove(TRIP_KEY);
  const [state, nonce, code_verifier] = kept?.split(' ') ?? [];

  if (!state || query.get('state') !== state) throw new ShownError(RETURN_NOT_VALID);
  if (query.get('error') === 'access_denied') throw new ShownError(TRIP_CANCELLED);
  const sign_in = { code: query.get('code'), code_verifier, nonce };
  const parsed = googleSignInRequestSchema.safeParse(sign_in);
  if (query.has('error') || !parsed.success) throw new ShownError(TRIP_NOT_FINISHED);
  return parsed.data;
}

function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}
