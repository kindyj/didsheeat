import assert from 'node:assert/strict';

import type { SendRequest } from '../ports/send-request.ts';

export const TEST_CONTAINER = {
  container_url: 'https://examplebackups.blob.core.windows.net/database',
  identity_endpoint: 'http://127.0.0.1:1/msi/token',
  identity_header: 'not-an-identity-header',
};
const ACCESS_TOKEN = 'not-an-access-token';

/**
 * Azure Blob Storage and the web app's token service, in memory, as far as the backups use them. The
 * identity may list the blobs and add a new one, as in `azure/backup-storage.json`.
 */
export function blobStorageInMemory(now: () => Date, { page_size = 5000 } = {}) {
  const blobs = new Map<string, { contents: Buffer; saved_at: Date }>();
  let is_down = false;

  const refuse = (status: number, code: string) =>
    new Response(null, { status, headers: { 'x-ms-error-code': code } });

  function giveToken(url: URL, headers: Headers): Response {
    assert.equal(url.searchParams.get('resource'), 'https://storage.azure.com/');
    assert.equal(url.searchParams.get('api-version'), '2019-08-01');
    assert.equal(headers.get('x-identity-header'), TEST_CONTAINER.identity_header);
    return Response.json({ access_token: ACCESS_TOKEN, token_type: 'Bearer' });
  }

  function listBlobs(query: URLSearchParams): Response {
    assert.equal(query.get('restype'), 'container');
    const start = Number((query.get('marker') ?? 'from&0').split('&')[1]);
    const page = [...blobs]
      .slice(start, start + page_size)
      .map(
        ([name, { contents, saved_at }]) =>
          `<Blob><Name>${name}</Name><Properties><Creation-Time>${saved_at.toUTCString()}` +
          `</Creation-Time><Content-Length>${contents.length}</Content-Length><BlobType>BlockBlob</BlobType></Properties><OrMetadata /></Blob>`,
      );
    const end = start + page_size;
    const next = end < blobs.size ? `<NextMarker>from&amp;${end}</NextMarker>` : '<NextMarker />';
    return new Response(
      '\uFEFF<?xml version="1.0" encoding="utf-8"?><EnumerationResults ContainerName="database">' +
        `<Blobs>${page.join('')}</Blobs>${next}</EnumerationResults>`,
    );
  }

  const sendRequest: SendRequest = async (address, init) => {
    if (is_down) {
      throw new TypeError('fetch failed', {
        cause: Object.assign(new Error(address), { code: 'ECONNREFUSED' }),
      });
    }
    const headers = new Headers(init.headers);
    const url = new URL(address);
    if (address.startsWith(TEST_CONTAINER.identity_endpoint)) return giveToken(url, headers);
    const container = `${url.origin}/${url.pathname.split('/')[1]}`;
    assert.equal(container, TEST_CONTAINER.container_url);
    if (headers.get('authorization') !== `Bearer ${ACCESS_TOKEN}`) {
      return refuse(401, 'NoAuthenticationInformation');
    }
    assert.ok(headers.get('x-ms-version') && headers.get('x-ms-date'));

    if (init.method === 'GET' && url.searchParams.get('comp') === 'list') {
      return listBlobs(url.searchParams);
    }
    if (init.method !== 'PUT') return refuse(403, 'AuthorizationPermissionMismatch');
    const name = address.slice(TEST_CONTAINER.container_url.length + 1);
    assert.equal(headers.get('x-ms-blob-type'), 'BlockBlob');
    assert.equal(headers.get('if-none-match'), '*');
    if (blobs.has(name)) return refuse(412, 'ConditionNotMet');
    const contents = Buffer.from(await new Response(init.body).arrayBuffer());
    blobs.set(name, { contents, saved_at: now() });
    return new Response(null, { status: 201 });
  };

  return {
    sendRequest,
    names: () => [...blobs.keys()],
    contents: (name: string) => blobs.get(name)?.contents ?? assert.fail(name),
    remove: (name: string) => blobs.delete(name),
    /** Puts a blob there, as somebody other than the server. */
    put: (name: string, size_bytes: number, saved_at = now()) =>
      blobs.set(name, { contents: Buffer.alloc(size_bytes), saved_at }),
    goDown: () => (is_down = true),
    comeBack: () => (is_down = false),
  };
}
