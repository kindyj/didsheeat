import {
  errorReplySchema,
  googleSetupSchema,
  healthReplySchema,
  householdSchema,
  sessionReplySchema,
  type AcceptInvitationRequest,
  type Credentials,
  type GoogleSetup,
  type GoogleSignInRequest,
  type HealthReply,
  type Household,
  type NewPasswordRequest,
  type SessionReply,
  type SignUpRequest,
} from '@didsheeat/shared';

import { createEntryCalls, type EntryCalls } from './entry-calls.ts';
import { RefusedError, UnreachableError } from './errors.ts';

export interface Api extends EntryCalls {
  getHealth(): Promise<HealthReply>;
  signUp(sign_up: SignUpRequest): Promise<void>;
  confirmSignUp(link_token: string): Promise<void>;
  signIn(credentials: Credentials): Promise<SessionReply>;
  /** Whether the server has signing in with Google switched on. */
  getGoogleSetup(): Promise<GoogleSetup>;
  signInWithGoogle(sign_in: GoogleSignInRequest): Promise<SessionReply>;
  /** Takes the token, because the device forgets it before the server is asked. */
  signOut(token: string): Promise<void>;
  requestPasswordReset(email: string): Promise<void>;
  resetPassword(new_password: NewPasswordRequest): Promise<void>;
  acceptInvitation(accepting: AcceptInvitationRequest): Promise<Household>;
  getHousehold(): Promise<Household>;
  inviteCaregiver(email: string): Promise<void>;
  /** Answers with the fresh household the caregiver is in now. */
  leaveHousehold(): Promise<Household>;
  removeCaregiver(caregiver_id: string): Promise<void>;
  /** Hands the owner's role to another caregiver of the household. */
  makeOwner(caregiver_id: string): Promise<Household>;
  deleteAccount(): Promise<void>;
}

/** What the api needs of this device's session. */
interface TokenHolder {
  getToken(): string | undefined;
  /** Called with the token the server refused. */
  end(token: string): Promise<void>;
}

interface ApiOptions {
  base_url: string;
  session: TokenHolder;
  /** Called each time the server answers, whatever it says. */
  onAnswer?: () => void;
  /** A test passes its own in place of `fetch`. */
  send?: typeof fetch;
}

/** Calls the server's routes below `base_url`. */
export function createApi({ base_url, session, onAnswer, send = fetch }: ApiOptions): Api {
  async function call(method: string, path: string, body?: unknown, token?: string) {
    const headers = {
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
    };
    const sent_body = body === undefined ? {} : { body: JSON.stringify(body) };

    let response: Response;
    try {
      response = await send(`${base_url}/api${path}`, { method, headers, ...sent_body });
    } catch (cause) {
      throw new UnreachableError(cause);
    }
    onAnswer?.();
    if (response.ok) return response;
    if (response.status === 401 && token !== undefined) {
      // A storage that fails here must not hide why the server refused.
      await session.end(token).catch(() => undefined);
    }
    throw new RefusedError(response.status, await readErrorWords(response));
  }

  /** For the routes that need a caregiver. A 401 from one signs this device out. */
  const callSignedIn = (method: string, path: string, body?: unknown) =>
    call(method, path, body, session.getToken());

  return {
    async getHealth() {
      return healthReplySchema.parse(await (await call('GET', '/health')).json());
    },
    async signUp(sign_up) {
      await call('POST', '/sign-up', sign_up);
    },
    async confirmSignUp(link_token) {
      await call('POST', '/sign-up/confirm', { token: link_token });
    },
    async signIn(credentials) {
      return sessionReplySchema.parse(await (await call('POST', '/sign-in', credentials)).json());
    },
    async getGoogleSetup() {
      return googleSetupSchema.parse(await (await call('GET', '/sign-in/google')).json());
    },
    async signInWithGoogle(sign_in) {
      const response = await call('POST', '/sign-in/google', sign_in);
      return sessionReplySchema.parse(await response.json());
    },
    async signOut(token) {
      await call('POST', '/sign-out', undefined, token);
    },
    async requestPasswordReset(email) {
      await call('POST', '/password-reset', { email });
    },
    async resetPassword(new_password) {
      await call('POST', '/password-reset/confirm', new_password);
    },
    async acceptInvitation(accepting) {
      const response = await callSignedIn('POST', '/invitations/accept', accepting);
      return householdSchema.parse(await response.json());
    },
    async getHousehold() {
      return householdSchema.parse(await (await callSignedIn('GET', '/household')).json());
    },
    async inviteCaregiver(email) {
      await callSignedIn('POST', '/household/invitations', { email });
    },
    async leaveHousehold() {
      return householdSchema.parse(await (await callSignedIn('POST', '/household/leave')).json());
    },
    async removeCaregiver(caregiver_id) {
      await callSignedIn('DELETE', `/household/caregivers/${caregiver_id}`);
    },
    async makeOwner(caregiver_id) {
      const response = await callSignedIn('PUT', '/household/owner', { caregiver_id });
      return householdSchema.parse(await response.json());
    },
    async deleteAccount() {
      await callSignedIn('DELETE', '/account');
    },

    ...createEntryCalls(callSignedIn),
  };
}

/** The server's own words, or none when something in front of it answered instead. */
async function readErrorWords(response: Response): Promise<string | undefined> {
  const reply: unknown = await response.json().catch(() => undefined);
  return errorReplySchema.safeParse(reply).data?.error;
}
