/** Run by `npm run build:web` when Expo has written the website to `client/dist`. */
import { fileURLToPath } from 'node:url';

import { WORKER_FILE, writeShellWorker } from './write-shell-worker.ts';

const { build, files } = writeShellWorker(fileURLToPath(new URL('../../dist', import.meta.url)));
console.log(`Wrote ${WORKER_FILE} for build ${build}, which keeps ${files.length} files.`);
