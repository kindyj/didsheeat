import { openAsBlob } from 'node:fs';

import { z } from 'zod';

import type { BackupStorage, SavedBackup } from './backup-storage.ts';
import type { Clock } from './clock.ts';
import { failureName, type SendRequest } from './send-request.ts';

/** Allows one upload of up to 5,000 MiB. */
const STORAGE_VERSION = '2023-11-03';
const STORAGE_RESOURCE = 'https://storage.azure.com/';
const IDENTITY_VERSION = '2019-08-01';
const TIMEOUT_MS = 10_000;
/** For a request that carries a whole database. */
const TRANSFER_TIMEOUT_MS = 10 * 60_000;

export interface AzureBlobOptions {
  /** The container, as https://<account>.blob.core.windows.net/<container>. */
  container_url: string;
  /** Azure gives the app these two once it has a managed identity. They are asked for a token. */
  identity_endpoint: string | undefined;
  identity_header: string | undefined;
  clock: Clock;
  log_error: (error: unknown) => void;
  sendRequest?: SendRequest | undefined;
}

/** When to give up on a request. */
interface Limits {
  timeout_ms?: number;
  stop: AbortSignal | undefined;
}

const tokenSchema = z.object({ access_token: z.string().min(1) });

/**
 * The content types the log names. Any other is called `another`, so that no text of the answer,
 * which can hold a secret, reaches the log.
 */
const NAMED_CONTENT_TYPES = [
  'application/json',
  'application/xml',
  'text/html',
  'text/plain',
  'text/xml',
];

/**
 * Keeps backups in an Azure Blob Storage container, as the web app's managed identity, so there is
 * no key to keep.
 * https://learn.microsoft.com/en-us/azure/app-service/overview-managed-identity#rest-endpoint-reference
 * https://learn.microsoft.com/en-us/rest/api/storageservices/put-blob
 * https://learn.microsoft.com/en-us/rest/api/storageservices/list-blobs
 *
 * What it throws ends up in the server's log, so it names only the kind of failure.
 */
export function azureBlobStorage({
  container_url,
  identity_endpoint,
  identity_header,
  clock,
  log_error,
  sendRequest = fetch,
}: AzureBlobOptions): BackupStorage {
  async function ask(
    url: string,
    init: RequestInit,
    { timeout_ms = TIMEOUT_MS, stop }: Limits,
  ): Promise<Response> {
    try {
      const signal = AbortSignal.any([AbortSignal.timeout(timeout_ms), ...(stop ? [stop] : [])]);
      return await sendRequest(url, { ...init, redirect: 'error', signal });
    } catch (error) {
      throw failure(`it could not be reached (${failureName(error)})`);
    }
  }

  async function accessToken(stop: AbortSignal | undefined): Promise<string> {
    if (identity_endpoint === undefined || identity_header === undefined) {
      throw failure('the web app has no managed identity');
    }
    const query = new URLSearchParams({
      resource: STORAGE_RESOURCE,
      'api-version': IDENTITY_VERSION,
    });
    const response = await ask(
      `${identity_endpoint}?${query}`,
      { headers: { 'x-identity-header': identity_header } },
      { stop },
    );
    if (!response.ok) throw failure(`asking for a token was answered ${response.status}`);
    return readToken(response);
  }

  /** `path` is what follows the container's address. */
  async function askStorage(
    path: string,
    { headers, ...init }: { method: string; headers?: Record<string, string>; body?: Blob },
    limits: Limits,
  ): Promise<Response> {
    const authorization = `Bearer ${await accessToken(limits.stop)}`;
    const dated = { 'x-ms-version': STORAGE_VERSION, 'x-ms-date': clock.now().toUTCString() };
    return ask(
      `${container_url}${path}`,
      { ...init, headers: { ...headers, ...dated, authorization } },
      limits,
    );
  }

  return {
    async list(stop) {
      const backups: SavedBackup[] = [];
      let skipped_count = 0;
      let marker: string | undefined;
      do {
        const query = new URLSearchParams({ restype: 'container', comp: 'list' });
        if (marker !== undefined) query.set('marker', marker);
        const response = await askStorage(`?${query}`, { method: 'GET' }, { stop });
        if (!response.ok) throw refusal(response);
        const page = readPage(await response.text().catch(() => ''));
        backups.push(...page.backups);
        skipped_count += page.skipped_count;
        marker = page.next_marker;
      } while (marker !== undefined);
      if (skipped_count > 0) {
        log_error(
          new Error(`Skipped ${skipped_count} files in the backup storage: unreadable entry.`),
        );
      }
      return backups;
    },
    async upload(name, file_path, stop) {
      const response = await askStorage(
        `/${name}`,
        {
          method: 'PUT',
          headers: { 'x-ms-blob-type': 'BlockBlob', 'if-none-match': '*' },
          body: await openAsBlob(file_path),
        },
        { timeout_ms: TRANSFER_TIMEOUT_MS, stop },
      );
      if (response.status !== 201) throw refusal(response);
    },
  };
}

/** What it throws says how the answer was wrong, and quotes nothing from it. */
async function readToken(response: Response): Promise<string> {
  let body: unknown;
  try {
    body = await response.json();
  } catch (error) {
    throw unreadableToken(response, `reading its body failed with ${failureName(error)}`);
  }
  const answer = tokenSchema.safeParse(body);
  if (answer.success) return answer.data.access_token;
  const [issue] = answer.error.issues;
  const field = issue?.path.join('.') || 'the body';
  throw unreadableToken(response, `${field} failed as ${issue?.code}`);
}

function unreadableToken(response: Response, fault: string): Error {
  const sent_type = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
  const content_type =
    sent_type === undefined
      ? 'none'
      : NAMED_CONTENT_TYPES.includes(sent_type)
        ? sent_type
        : 'another';
  return failure(
    `the answer holding its token could not be read (status ${response.status}, content type ${content_type}, ${fault})`,
  );
}

/**
 * Reads one page of the XML that lists blobs. The list goes on when there is a next marker. A blob
 * without a name, a time or a size that can be read is left out: it is none of the server's.
 */
function readPage(xml: string): {
  backups: SavedBackup[];
  skipped_count: number;
  next_marker: string | undefined;
} {
  if (!xml.includes('</EnumerationResults>')) throw failure('its list could not be read');
  const blobs = [...xml.matchAll(/<Blob>(.*?)<\/Blob>/gs)];
  const backups = blobs.flatMap(([, blob = '']) => {
    const name = /<Name>([^<]+)<\/Name>/.exec(blob)?.[1];
    const saved_at = new Date(/<Creation-Time>([^<]+)<\/Creation-Time>/.exec(blob)?.[1] ?? '');
    const size_bytes = /<Content-Length>(\d+)<\/Content-Length>/.exec(blob)?.[1];
    if (name === undefined || size_bytes === undefined || Number.isNaN(saved_at.getTime())) {
      return [];
    }
    return [{ name, saved_at, size_bytes: Number(size_bytes) }];
  });
  const next_marker = /<NextMarker>([^<]+)<\/NextMarker>/.exec(xml)?.[1];
  return {
    backups,
    skipped_count: blobs.length - backups.length,
    next_marker: next_marker?.replaceAll('&amp;', '&'),
  };
}

function failure(reason: string): Error {
  return new Error(`Backup storage could not be used: ${reason}.`);
}

/** Such as `AuthorizationPermissionMismatch`, which Azure names in a header. */
function refusal(response: Response): Error {
  const code = response.headers.get('x-ms-error-code') ?? '';
  const reason = /^[A-Za-z]+$/.test(code) ? code : 'no reason given';
  return failure(`it answered ${response.status} (${reason})`);
}
