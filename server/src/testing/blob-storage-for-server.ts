/**
 * Loaded by a test before the real server, which then finds this in place of the network. What is
 * uploaded lands in the folder BLOBS_FOLDER. STORAGE_BEHAVIOUR is described in `running-server.ts`.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { systemClock } from '../ports/system-clock.ts';
import { blobStorageInMemory } from './blob-storage.ts';

const { BLOBS_FOLDER = '', STORAGE_BEHAVIOUR } = process.env;
const blobs = blobStorageInMemory(systemClock.now);
if (STORAGE_BEHAVIOUR === 'is-down') blobs.goDown();

globalThis.fetch = async (address, init = {}) => {
  if (STORAGE_BEHAVIOUR === 'stops-server' && init.method === 'PUT') return stopServer(init);
  const answer = await blobs.sendRequest(String(address), init);
  for (const name of blobs.names()) writeFileSync(join(BLOBS_FOLDER, name), blobs.contents(name));
  return answer;
};

/** Windows has no signal that a server can catch, so it is told from within. */
function stopServer({ signal }: RequestInit): Promise<Response> {
  setImmediate(() => process.emit('SIGTERM'));
  return new Promise((_resolve, reject) => {
    signal?.addEventListener('abort', () => {
      writeFileSync(join(BLOBS_FOLDER, 'broken-off'), '');
      reject(signal.reason);
    });
  });
}
