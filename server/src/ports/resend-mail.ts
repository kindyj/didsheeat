import { z } from 'zod';

import type { Mail } from './mail.ts';
import { failureName, type SendRequest } from './send-request.ts';

const SEND_URL = 'https://api.resend.com/emails';
const TIMEOUT_MS = 10_000;

interface ResendOptions {
  api_key: string;
  /** The sender, as `Name <address>` or an address alone, on a domain verified at Resend. */
  from: string;
  sendRequest?: SendRequest | undefined;
}

const refusalSchema = z.object({ name: z.string().regex(/^[a-z_]+$/) });

/**
 * Sends mail through Resend's HTTP API. https://resend.com/docs/api-reference/emails/send-email
 *
 * What it throws ends up in the server's log, so it names only the kind of failure: Resend's own
 * message can quote the recipient, and an error from `fetch` can quote a header.
 */
export function resendMail({ api_key, from, sendRequest = fetch }: ResendOptions): Mail {
  return {
    async send({ to, subject, text }) {
      let response: Response;
      try {
        response = await sendRequest(SEND_URL, {
          method: 'POST',
          headers: {
            authorization: `Bearer ${api_key}`,
            'content-type': 'application/json',
            // Resend refuses a request without one.
            'user-agent': 'didsheeat',
          },
          body: JSON.stringify({ from, to, subject, text }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
      } catch (error) {
        throw new Error(`Mail was not sent: Resend could not be reached (${failureName(error)}).`);
      }
      if (!response.ok) {
        const refusal = await refusalName(response);
        throw new Error(`Mail was not sent: Resend answered ${response.status} (${refusal}).`);
      }
      await response.body?.cancel();
    },
  };
}

/** Such as `validation_error`. A proxy in between may answer with something other than JSON. */
async function refusalName(response: Response): Promise<string> {
  const body: unknown = await response.json().catch(() => undefined);
  const refusal = refusalSchema.safeParse(body);
  return refusal.success ? refusal.data.name : 'no reason given';
}
