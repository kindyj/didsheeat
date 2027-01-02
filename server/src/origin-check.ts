import { createHash, timingSafeEqual } from 'node:crypto';

import type { Request, RequestHandler } from 'express';

import { ReplyError } from './reply-error.ts';

/** The header that a rule at Cloudflare puts the secret in. */
const ORIGIN_HEADER = 'X-Origin-Auth';

export interface OriginSettings {
  /** The values taken. There are two while the secret is being changed. */
  secrets: string[];
  /** Counts the requests it would refuse, and refuses none. */
  is_report_only: boolean;
}

interface OriginCheck {
  checkOrigin: RequestHandler;
  /** How many requests it would have refused since the start, when it only reports. */
  countWouldRefuse: () => number | undefined;
}

/** Refuses a request that does not carry a secret. Without settings every request goes through. */
export function originCheck(settings: OriginSettings | undefined): OriginCheck {
  if (!settings) {
    return {
      checkOrigin: (_request, _response, next) => next(),
      countWouldRefuse: () => undefined,
    };
  }
  const { is_report_only } = settings;
  const secret_hashes = settings.secrets.map(hash);
  let would_refuse_count = 0;

  return {
    checkOrigin(request, response, next) {
      if (isHealthRequest(request) || carriesOneOf(secret_hashes, request)) {
        next();
        return;
      }
      if (is_report_only) {
        would_refuse_count += 1;
        next();
        return;
      }
      // Closing the connection leaves the rest of a body unread.
      response.set({ 'Cache-Control': 'no-store', Connection: 'close' });
      throw new ReplyError(403, 'Refused.');
    },
    countWouldRefuse: () => (is_report_only ? would_refuse_count : undefined),
  };
}

/** Open to all, so that App Service's Health check, which does not pass Cloudflare, can use it. */
const isHealthRequest = ({ method, path }: Request) => method === 'GET' && path === '/api/health';

/** Hashes have one length, and each is compared, so the time taken says nothing of a secret. */
function carriesOneOf(secret_hashes: Buffer[], request: Request): boolean {
  // Node joins two headers of one name with a comma, which no secret holds.
  const sent_hash = hash(request.get(ORIGIN_HEADER) ?? '');
  return secret_hashes.map((secret_hash) => timingSafeEqual(secret_hash, sent_hash)).includes(true);
}

const hash = (value: string) => createHash('sha256').update(value).digest();
