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
  sendRequest?: SendRequest | undefined;
}

const tokenSchema = z.object({ access_token: z.string().min(1) });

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
  sendRequest = fetch,
}: AzureBlobOptions): BackupStorage {
  async function ask(url: string, init: RequestInit, timeout_ms = TIMEOUT_MS): Promise<Response> {
    try {
      const signal = AbortSignal.timeout(timeout_ms);
      return await sendRequest(url, { ...init, redirect: 'error', signal });
    } catch (error) {
      throw failure(`it could not be reached (${failureName(error)})`);
    }
  }

  async function accessToken(): Promise<string> {
    if (identity_endpoint === undefined || identity_header === undefined) {
      throw failure('the web app has no managed identity');
    }
    const query = new URLSearchParams({
      resource: STORAGE_RESOURCE,
      'api-version': IDENTITY_VERSION,
    });
    const response = await ask(`${identity_endpoint}?${query}`, {
      headers: { 'x-identity-header': identity_header },
    });
    if (!response.ok) throw failure(`asking for a token was answered ${response.status}`);
    const answer = tokenSchema.safeParse(await response.json().catch(() => undefined));
    if (!answer.success) throw failure('the answer holding its token could not be read');
    return answer.data.access_token;
  }

  /** `path` is what follows the container's address. */
  async function askStorage(
    path: string,
    { headers, ...init }: { method: string; headers?: Record<string, string>; body?: Blob },
    timeout_ms?: number,
  ): Promise<Response> {
    const authorization = `Bearer ${await accessToken()}`;
    const dated = { 'x-ms-version': STORAGE_VERSION, 'x-ms-date': clock.now().toUTCString() };
    return ask(
      `${container_url}${path}`,
      { ...init, headers: { ...headers, ...dated, authorization } },
      timeout_ms,
    );
  }

  return {
    async list() {
      const backups: SavedBackup[] = [];
      let marker: string | undefined;
      do {
        const query = new URLSearchParams({ restype: 'container', comp: 'list' });
        if (marker !== undefined) query.set('marker', marker);
        const response = await askStorage(`?${query}`, { method: 'GET' });
        if (!response.ok) throw refusal(response);
        const page = readPage(await response.text().catch(() => ''));
        backups.push(...page.backups);
        marker = page.next_marker;
      } while (marker !== undefined);
      return backups;
    },
    async upload(name, file_path) {
      const response = await askStorage(
        `/${name}`,
        {
          method: 'PUT',
          headers: { 'x-ms-blob-type': 'BlockBlob', 'if-none-match': '*' },
          body: await openAsBlob(file_path),
        },
        TRANSFER_TIMEOUT_MS,
      );
      if (response.status !== 201) throw refusal(response);
    },
  };
}

/** Reads one page of the XML that lists blobs. The list goes on when there is a next marker. */
function readPage(xml: string): { backups: SavedBackup[]; next_marker: string | undefined } {
  if (!xml.includes('</EnumerationResults>')) throw failure('its list could not be read');
  const backups = [...xml.matchAll(/<Blob>(.*?)<\/Blob>/gs)].map(([, blob = '']) => {
    const name = /<Name>([^<]+)<\/Name>/.exec(blob)?.[1];
    const saved_at = new Date(/<Creation-Time>([^<]+)<\/Creation-Time>/.exec(blob)?.[1] ?? '');
    if (name === undefined || Number.isNaN(saved_at.getTime())) {
      throw failure('its list could not be read');
    }
    return { name, saved_at };
  });
  const next_marker = /<NextMarker>([^<]+)<\/NextMarker>/.exec(xml)?.[1];
  return { backups, next_marker: next_marker?.replaceAll('&amp;', '&') };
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
