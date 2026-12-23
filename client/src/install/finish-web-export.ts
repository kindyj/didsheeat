/**
 * Run by npm after `build:web`, with the folder Expo has just written the website to. It is a
 * script of its own, `postbuild:web`, so that what is added to `build:web`, such as `--clear`,
 * reaches Expo.
 */
import { statSync } from 'node:fs';
import { join } from 'node:path';

import { writeShellWorker } from './write-shell-worker.ts';

const [, , export_dir] = process.argv;
if (export_dir === undefined) throw new Error('Name the folder of the web export.');

// Expo writes the page anew each time, so its own time is that of the build.
const built_at_ms = Math.floor(statSync(join(export_dir, 'index.html')).mtimeMs);
writeShellWorker(export_dir, built_at_ms);
