import { createHash } from 'node:crypto';

import type { RequestHandler } from 'express';

interface Site {
  /** The website's page, as it is served. */
  page: string;
  /** Where people open the site. */
  public_url: string;
}

/** Puts the standard headers on an answer, whatever it turns out to be. */
export function responseHeaders({ page, public_url }: Site): RequestHandler {
  const headers = {
    'Content-Security-Policy': contentSecurityPolicy(page),
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    ...(public_url.startsWith('https://') && {
      'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
    }),
  };
  return (_request, response, next) => {
    response.set(headers);
    next();
  };
}

/** Everything comes from the site itself. The page's own styles are allowed by their hashes. */
function contentSecurityPolicy(page: string): string {
  return [
    "default-src 'self'",
    ["style-src 'self'", ...inlineStyles(page).map(hashSource)].join(' '),
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ].join('; ');
}

function inlineStyles(page: string): string[] {
  // A browser reads every line end of a page as \n, and hashes what it has read.
  const read_page = page.replace(/\r\n?/g, '\n');
  return Array.from(read_page.matchAll(/<style\b[^>]*>(.*?)<\/style>/gis), ([, css = '']) => css);
}

const hashSource = (css: string) => `'sha256-${createHash('sha256').update(css).digest('base64')}'`;
