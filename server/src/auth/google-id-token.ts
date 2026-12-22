import { verify } from 'node:crypto';

import { emailSchema } from '@didsheeat/shared';
import { z } from 'zod';

import type { Clock } from '../ports/index.ts';
import type { FindGoogleKey } from './google-keys.ts';

const MAX_ID_TOKEN_LENGTH = 8192;
const CLOCK_ALLOWANCE_SECS = 60;

/** Three parts, none empty: https://www.rfc-editor.org/rfc/rfc7515#section-7.1 */
const COMPACT_FORM = /^([\w-]+)\.([\w-]+)\.([\w-]+)$/;

const headerSchema = z.object({
  alg: z.literal('RS256'),
  kid: z.string(),
  /** Extensions the reader must understand. This one understands none. */
  crit: z.never().optional(),
});

/** Thrown for an id token that cannot be trusted. Names the parts that were wrong, not what they held. */
export class RefusedIdToken extends Error {
  constructor(parts: string) {
    super(`Google's id token was refused for its ${parts}.`);
  }
}

interface Checks {
  client_id: string;
  /** The one the website sent to Google for this trip. */
  nonce: string;
  findKey: FindGoogleKey;
  clock: Clock;
}

/** What Google says of the person signing in, once its signature and every claim have been checked. */
export async function readIdToken(
  id_token: string,
  { client_id, nonce, findKey, clock }: Checks,
): Promise<GoogleClaims> {
  const [, header, claims, signature] =
    (id_token.length <= MAX_ID_TOKEN_LENGTH && COMPACT_FORM.exec(id_token)) || [];
  if (!header || !claims || !signature) throw new RefusedIdToken('form');

  const key = await findKey(parsePart(headerSchema, header).kid);
  if (!key) throw new RefusedIdToken('kid');
  const signed = Buffer.from(`${header}.${claims}`);
  if (!verify('RSA-SHA256', signed, key, Buffer.from(signature, 'base64url'))) {
    throw new RefusedIdToken('signature');
  }
  const now_secs = clock.now().getTime() / 1000;
  return parsePart(claimsSchema({ client_id, nonce, now_secs }), claims);
}

function parsePart<Schema extends z.ZodType>(schema: Schema, part: string): z.output<Schema> {
  let decoded: unknown;
  try {
    decoded = JSON.parse(Buffer.from(part, 'base64url').toString());
  } catch {
    throw new RefusedIdToken('form');
  }
  const parsed = schema.safeParse(decoded);
  if (parsed.success) return parsed.data;
  throw new RefusedIdToken(parsed.error.issues.map(({ path }) => path.join('.')).join(', '));
}

/** Each claim that is used or relied on: https://openid.net/specs/openid-connect-core-1_0.html */
const claimsSchema = (expected: Pick<Checks, 'client_id' | 'nonce'> & { now_secs: number }) =>
  z.object({
    iss: z.enum(['https://accounts.google.com', 'accounts.google.com']),
    aud: z.literal(expected.client_id),
    exp: z.number().gt(expected.now_secs),
    iat: z.number().max(expected.now_secs + CLOCK_ALLOWANCE_SECS),
    nonce: z.literal(expected.nonce),
    /** The Google account, for good. Its address can change. */
    sub: z.string().min(1).max(255),
    email: emailSchema,
    // Text in the example in Google's documentation, and a boolean in OpenID Connect.
    email_verified: z.union([z.literal(true), z.literal('true')]),
    /** The Google Workspace the account belongs to, if it belongs to one. */
    hd: z.string().min(1).optional(),
  });

export type GoogleClaims = z.infer<ReturnType<typeof claimsSchema>>;
