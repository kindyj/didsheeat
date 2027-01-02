/**
 * Run as `npm run build:web`: Expo writes the website into `dist`, then the export is finished.
 * `.npmrc` turns install scripts off, and npm then runs no `post` script, so both steps are here.
 * What is added to `build:web`, such as `--clear`, goes to Expo.
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

function runNode(args: string[]): void {
  const { status } = spawnSync(process.execPath, args, { stdio: 'inherit' });
  if (status !== 0) process.exit(status ?? 1);
}

const fromHere = (path: string) => fileURLToPath(new URL(path, import.meta.url));
// npm keeps the workspaces' packages at the repository's root.
const expo_cli = fromHere('../../../node_modules/expo/bin/cli');
runNode([expo_cli, 'export', '--platform', 'web', ...process.argv.slice(2)]);
// This process's own arguments to Node are what let it load TypeScript.
runNode([...process.execArgv, fromHere('finish-web-export.ts'), 'dist']);
