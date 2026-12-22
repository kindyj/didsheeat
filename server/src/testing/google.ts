import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto';

import type { Google, GoogleKey } from '../ports/index.ts';
import { TEST_NOW, type TestServer } from './test-server.ts';

const NOW_SECS = new Date(TEST_NOW).getTime() / 1000;

/** What a browser back from Google sends. */
export const GOOGLE_SIGN_IN = {
  code: '4/a-code-from-google',
  code_verifier: 'a-verifier-made-by-the-website-for-this-trip-only',
  nonce: 'a-nonce-made-by-the-website-for-this-trip-only',
};

/** What Google says of somebody whose mailbox it runs, in a Workspace. */
export const ADAS_CLAIMS = {
  iss: 'https://accounts.google.com',
  aud: '1234567890-abc123.apps.googleusercontent.com',
  sub: '110169484474386276334',
  hd: 'example.com',
  email: 'ada@example.com',
  email_verified: true,
  iat: NOW_SECS,
  exp: NOW_SECS + 3600,
  nonce: GOOGLE_SIGN_IN.nonce,
};

/** Made when the tests run and kept nowhere. Slow to make, so a file's tests share them. */
export const GOOGLE_KEY = generateKeyPairSync('rsa', { modulusLength: 2048 });
export const ANOTHER_KEY = generateKeyPairSync('rsa', { modulusLength: 2048 });

export function publishedKey(kid: string, public_key: KeyObject): GoogleKey {
  const { n = '', e = '' } = public_key.export({ format: 'jwk' });
  return { kid, n, e };
}

const base64url = (part: unknown) => Buffer.from(JSON.stringify(part)).toString('base64url');

export function signIdToken(
  claims: Record<string, unknown> = ADAS_CLAIMS,
  { header = {}, key = GOOGLE_KEY.privateKey }: { header?: object; key?: KeyObject } = {},
): string {
  const signed = `${base64url({ alg: 'RS256', kid: 'key-1', typ: 'JWT', ...header })}.${base64url(claims)}`;
  return `${signed}.${sign('RSA-SHA256', Buffer.from(signed), key).toString('base64url')}`;
}

/** Google for tests: answers every code with the same id token, and counts what it is asked. */
export function standInGoogle(claims: Record<string, unknown> = ADAS_CLAIMS) {
  const grants: Parameters<Google['exchangeCode']>[0][] = [];
  const stand_in = {
    client_id: ADAS_CLAIMS.aud,
    grants,
    key_fetches: 0,
    /** Undefined refuses the code. */
    id_token: signIdToken(claims) as string | undefined,
    key_set: { keys: [publishedKey('key-1', GOOGLE_KEY.publicKey)], max_age_secs: 3600 },
    async exchangeCode(grant: (typeof grants)[number]) {
      grants.push(grant);
      return stand_in.id_token;
    },
    async fetchKeySet() {
      stand_in.key_fetches += 1;
      return stand_in.key_set;
    },
  };
  return stand_in satisfies Google;
}

export function signInWithGoogle(server: TestServer, body: unknown = GOOGLE_SIGN_IN) {
  return server.api('POST', '/sign-in/google', { body });
}
