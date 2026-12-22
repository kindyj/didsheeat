import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { ModuleKind, ScriptTarget, transpileModule } from 'typescript';

import type { Shell } from './shell-worker.ts';

export const WORKER_FILE = 'app-shell-worker.js';
/** The browser reads the manifest itself, and `metadata.json` is Expo's own note. */
const NOT_SHELL = [WORKER_FILE, 'manifest.webmanifest', 'metadata.json'];

/** Writes the service worker into a finished web export, with the list of the files to keep. */
export function writeShellWorker(export_dir: string): Shell {
  const source = readFileSync(new URL('shell-worker.ts', import.meta.url), 'utf8');
  const shell = listShell(export_dir, source);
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

function listShell(export_dir: string, worker_source: string): Shell {
  const names = readdirSync(export_dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(join(export_dir, '/').length))
    .map((name) => name.replaceAll('\\', '/'))
    .filter((name) => !NOT_SHELL.includes(name))
    .sort();

  const build = createHash('sha256').update(worker_source);
  for (const name of names)
    build.update(`\n${name}\n`).update(readFileSync(join(export_dir, name)));

  const page = readFileSync(join(export_dir, 'index.html'), 'utf8');
  const page_scripts = [...page.matchAll(/<script[^>]* src="([^"]+)"/g)].flatMap(
    ([, path]) => path ?? [],
  );
  if (page_scripts.length === 0) throw new Error('The page of the web export names no script.');

  return {
    build: build.digest('hex').slice(0, 16),
    files: names.map((name) => (name === 'index.html' ? '/' : `/${name}`)),
    page_scripts,
  };
}
