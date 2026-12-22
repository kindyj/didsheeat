import { z } from 'zod';

import type { Google } from './google.ts';
import { failureName, type SendRequest } from './send-request.ts';

// Fixed here, as https://accounts.google.com/.well-known/openid-configuration gave them on
// 2026-12-22, so that nothing the server reads can send the client secret elsewhere.
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const KEY_SET_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const TIMEOUT_MS = 10_000;

interface GoogleOptions {
  client_id: string;
  client_secret: string;
  sendRequest?: SendRequest | undefined;
}

const refusalSchema = z.object({ error: z.string().regex(/^[a-z_]+$/) });
const tokensSchema = z.object({ id_token: z.string() });
const signingKeySchema = z.object({
  kid: z.string(),
  kty: z.literal('RSA'),
  alg: z.literal('RS256'),
  use: z.literal('sig'),
  n: z.string(),
  e: z.string(),
});
const keySetSchema = z.object({ keys: z.array(z.unknown()) });

/**
 * Reaches Google over HTTPS. https://developers.google.com/identity/openid-connect/openid-connect
 *
 * What it throws ends up in the server's log, so it names only the kind of failure.
 */
export function googleHttp({
  client_id,
  client_secret,
  sendRequest = fetch,
}: GoogleOptions): Google {
  async function ask(url: string, init: RequestInit = {}): Promise<Response> {
    try {
      const signal = AbortSignal.timeout(TIMEOUT_MS);
      return await sendRequest(url, { ...init, redirect: 'error', signal });
    } catch (error) {
      throw failure(`it could not be reached (${failureName(error)})`);
    }
  }

  return {
    client_id,
    async exchangeCode(grant) {
      const form = { ...grant, client_id, client_secret, grant_type: 'authorization_code' };
      const response = await ask(TOKEN_URL, { method: 'POST', body: new URLSearchParams(form) });
      if (!response.ok) {
        const reason = await refusalReason(response);
        if (reason === 'invalid_grant') return undefined;
        throw failure(`it answered ${response.status} (${reason})`);
      }
      return (await readAnswer(response, tokensSchema)).id_token;
    },
    async fetchKeySet() {
      const response = await ask(KEY_SET_URL);
      if (!response.ok) {
        throw failure(`it answered ${response.status} (${await refusalReason(response)})`);
      }
      const { keys } = await readAnswer(response, keySetSchema);
      return {
        keys: keys.flatMap((key) => {
          const { success, data: signing_key } = signingKeySchema.safeParse(key);
          return success ? [{ kid: signing_key.kid, n: signing_key.n, e: signing_key.e }] : [];
        }),
        max_age_secs: maxAgeSecs(response.headers),
      };
    },
  };
}

function failure(reason: string): Error {
  return new Error(`Google could not be used: ${reason}.`);
}

/** Such as `invalid_client`. A proxy in between may answer with something other than JSON. */
async function refusalReason(response: Response): Promise<string> {
  const refusal = refusalSchema.safeParse(await response.json().catch(() => undefined));
  return refusal.success ? refusal.data.error : 'no reason given';
}

async function readAnswer<Schema extends z.ZodType>(
  response: Response,
  schema: Schema,
): Promise<z.output<Schema>> {
  const answer = schema.safeParse(await response.json().catch(() => undefined));
  if (!answer.success) throw failure('its answer could not be read');
  return answer.data;
}

/** How much longer an answer may be kept: none, unless its headers say so. */
function maxAgeSecs(headers: Headers): number {
  const cache_control = headers.get('cache-control') ?? '';
  if (/\bno-(?:store|cache)\b/i.test(cache_control)) return 0;
  const max_age_secs = Number(/\bmax-age=(\d+)/i.exec(cache_control)?.[1] ?? 0);
  return Math.max(0, max_age_secs - (Number(headers.get('age')) || 0));
}
