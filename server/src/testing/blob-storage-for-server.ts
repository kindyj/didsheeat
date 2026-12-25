/**
 * Loaded by a test before the real server, which then finds this in place of the network. The
 * container is the folder in BLOBS_FOLDER. A file named `down` there makes the storage unreachable.
 */
import { existsSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { systemClock } from '../ports/system-clock.ts';
import { blobStorageInMemory } from './blob-storage.ts';

const folder = process.env.BLOBS_FOLDER ?? '';
const blobs = blobStorageInMemory(systemClock.now);

globalThis.fetch = async (address, init = {}) => {
  if (!statSync(folder).isDirectory()) throw new Error('BLOBS_FOLDER is not a folder.');
  if (existsSync(join(folder, 'down'))) blobs.goDown();
  const answer = await blobs.sendRequest(String(address), init);
  for (const name of blobs.names()) writeFileSync(join(folder, name), blobs.contents(name));
  return answer;
};
