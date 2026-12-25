import { openAsBlob } from 'node:fs';
import { writeFile } from 'node:fs/promises';

import { z } from 'zod';

import type { BackupStorage } from './backup-storage.ts';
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

  async function askStorage(
    name: string,
    { headers, ...init }: { method: string; headers?: Record<string, string>; body?: Blob },
    timeout_ms?: number,
  ): Promise<Response> {
    const authorization = `Bearer ${await accessToken()}`;
    const dated = { 'x-ms-version': STORAGE_VERSION, 'x-ms-date': clock.now().toUTCString() };
    return ask(
      `${container_url}/${name}`,
      { ...init, headers: { ...headers, ...dated, authorization } },
      timeout_ms,
    );
  }

  return {
    async savedAt(name) {
      const response = await askStorage(name, { method: 'HEAD' });
      if (response.status === 404) return undefined;
      if (!response.ok) throw refusal(response);
      const saved_at = new Date(response.headers.get('last-modified') ?? '');
      if (Number.isNaN(saved_at.getTime())) throw failure('it did not say when a backup was saved');
      return saved_at;
    },
    async upload(name, file_path) {
      const response = await askStorage(
        name,
        {
          method: 'PUT',
          headers: { 'x-ms-blob-type': 'BlockBlob', 'if-none-match': '*' },
          body: await openAsBlob(file_path),
        },
        TRANSFER_TIMEOUT_MS,
      );
      if (response.status !== 201) throw refusal(response);
    },
    async download(name, file_path) {
      const response = await askStorage(name, { method: 'GET' }, TRANSFER_TIMEOUT_MS);
      if (response.status === 404) throw failure(`it has no backup named ${name}`);
      if (!response.ok || !response.body) throw refusal(response);
      await writeFile(file_path, response.body, { flag: 'wx' });
    },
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
