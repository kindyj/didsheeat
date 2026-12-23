import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { GOOGLE_RETURN_PATH } from '@didsheeat/shared';
import { ModuleKind, ScriptTarget, transpileModule } from 'typescript';

import type { Shell } from './shell-worker.ts';

export const WORKER_FILE = 'app-shell-worker.js';
/** The browser reads the manifest itself, and `metadata.json` is Expo's own note. */
const NOT_SHELL = [WORKER_FILE, 'manifest.webmanifest', 'metadata.json'];

/** The tag in `client/public/index.html` that is filled in here. */
export const BUILT_AT_TAG = '<meta name="built-at-ms" content="" />';

/**
 * Writes the service worker into a finished web export, with the list of the files to keep, and
 * into both it and the page when the build was made, by which the page knows which one is newer.
 */
export function writeShellWorker(export_dir: string, built_at_ms: number): Shell {
  const source = readFileSync(new URL('shell-worker.ts', import.meta.url), 'utf8');
  const shell = listShell(export_dir, built_at_ms);
  const { outputText } = transpileModule(source, {
    compilerOptions: { module: ModuleKind.CommonJS, target: ScriptTarget.ES2022 },
  });
  // A worker is a plain script in every browser this runs in, so it gets its own `exports`.
  const script = `(() => {
const exports = {};
${outputText}
exports.startShellWorker(self, ${JSON.stringify(shell)});
})();
`;
  writeFileSync(join(export_dir, WORKER_FILE), script);
  return shell;
}

function listShell(export_dir: string, built_at_ms: number): Shell {
  const names = readdirSync(export_dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(join(export_dir, '/').length))
    .map((name) => name.replaceAll('\\', '/'))
    .filter((name) => !NOT_SHELL.includes(name))
    .sort();

  const page_file = join(export_dir, 'index.html');
  const page = readFileSync(page_file, 'utf8');
  if (!page.includes(BUILT_AT_TAG))
    throw new Error(`The page of the web export has no ${BUILT_AT_TAG}`);
  const page_scripts = [...page.matchAll(/<script[^>]* src="([^"]+)"/g)].flatMap(
    ([, path]) => path ?? [],
  );
  if (page_scripts.length === 0) throw new Error('The page of the web export names no script.');
  writeFileSync(
    page_file,
    page.replace(BUILT_AT_TAG, BUILT_AT_TAG.replace('""', `"${built_at_ms}"`)),
  );

  return {
    built_at_ms,
    files: names.map((name) => (name === 'index.html' ? '/' : `/${name}`)),
    page_scripts,
    server_pages: [GOOGLE_RETURN_PATH],
  };
}
