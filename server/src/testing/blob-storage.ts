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
 * identity may read a blob and add a new one, as in `azure/backup-storage.json`.
 */
export function blobStorageInMemory(now: () => Date) {
  const blobs = new Map<string, { contents: ArrayBuffer; saved_at: Date }>();
  let is_down = false;

  const refuse = (status: number, code: string) =>
    new Response(null, { status, headers: { 'x-ms-error-code': code } });

  function giveToken(url: URL, headers: Headers): Response {
    assert.equal(url.searchParams.get('resource'), 'https://storage.azure.com/');
    assert.equal(url.searchParams.get('api-version'), '2019-08-01');
    assert.equal(headers.get('x-identity-header'), TEST_CONTAINER.identity_header);
    return Response.json({ access_token: ACCESS_TOKEN, token_type: 'Bearer' });
  }

  const sendRequest: SendRequest = async (address, init) => {
    if (is_down) {
      throw new TypeError('fetch failed', {
        cause: Object.assign(new Error(address), { code: 'ECONNREFUSED' }),
      });
    }
    const headers = new Headers(init.headers);
    if (address.startsWith(TEST_CONTAINER.identity_endpoint)) {
      return giveToken(new URL(address), headers);
    }
    assert.ok(address.startsWith(`${TEST_CONTAINER.container_url}/`), address);
    if (headers.get('authorization') !== `Bearer ${ACCESS_TOKEN}`) {
      return refuse(401, 'NoAuthenticationInformation');
    }
    assert.ok(headers.get('x-ms-version') && headers.get('x-ms-date'));

    const name = address.slice(TEST_CONTAINER.container_url.length + 1);
    const blob = blobs.get(name);
    if (init.method === 'PUT') {
      assert.equal(headers.get('x-ms-blob-type'), 'BlockBlob');
      assert.equal(headers.get('if-none-match'), '*');
      if (blob) return refuse(412, 'ConditionNotMet');
      const contents = await new Response(init.body).arrayBuffer();
      blobs.set(name, { contents, saved_at: now() });
      return new Response(null, { status: 201 });
    }
    if (!blob) return refuse(404, 'BlobNotFound');
    return new Response(init.method === 'HEAD' ? null : blob.contents, {
      headers: { 'last-modified': blob.saved_at.toUTCString() },
    });
  };

  return {
    sendRequest,
    names: () => [...blobs.keys()],
    contents: (name: string) => Buffer.from(blobs.get(name)?.contents ?? assert.fail(name)),
    remove: (name: string) => blobs.delete(name),
    /** Puts these bytes in place of a backup. */
    spoil: (name: string, contents: Buffer) =>
      blobs.set(name, { contents: new Uint8Array(contents).buffer, saved_at: now() }),
    goDown: () => (is_down = true),
    comeBack: () => (is_down = false),
  };
}
