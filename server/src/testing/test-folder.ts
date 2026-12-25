import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { deleteFoldersOfEndedProcesses } from '../leftover-folders.ts';

const system_folder = tmpdir();
// A run that was cut off could not delete its own.
deleteFoldersOfEndedProcesses(system_folder, /^didsheeat-test-(\d+)-[A-Za-z0-9]{6}$/);

/** Everything this test process, and any it starts, writes to the temporary folder goes in here. */
const own_folder = mkdtempSync(join(system_folder, `didsheeat-test-${process.pid}-`));
for (const name of ['TMPDIR', 'TEMP', 'TMP']) process.env[name] = own_folder;
process.once('exit', () => rmSync(own_folder, { recursive: true, force: true, maxRetries: 5 }));

/** A new, empty folder. It goes with this process, if the test does not delete it before. */
export function newTestFolder(): Promise<string> {
  return mkdtemp(join(own_folder, 'folder-'));
}

/** What was left in the temporary folder by the code under test. */
export function leftInTemporaryFolder(): string[] {
  return readdirSync(own_folder).filter((name) => name.startsWith('didsheeat-'));
}
