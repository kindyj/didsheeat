import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const TIME_LIMIT_MS = 60_000;
const cut_off = pathToFileURL(join(import.meta.dirname, 'cut-off-at-move.ts')).href;

/** Runs the restore command as the owner does. */
export const runRestore = (...values: string[]) => start([], {}, values);

/** Runs it, and kills it once it has moved this many files. */
export const runRestoreUntilMove = (moves: number, ...values: string[]) =>
  start(['--import', cut_off], { MOVES: String(moves) }, values);

function start(node_options: string[], settings: NodeJS.ProcessEnv, values: string[]) {
  const command = join(import.meta.dirname, '..', 'restore-backup.ts');
  return spawnSync(process.execPath, ['--import', 'tsx', ...node_options, command, ...values], {
    env: { ...process.env, ...settings },
    encoding: 'utf8',
    timeout: TIME_LIMIT_MS,
  });
}
