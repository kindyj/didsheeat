/** Loaded by a test before the restore command: ends it, as a kill would, after MOVES moves. */
import files from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';

const { rename } = files;
let moves_left = Number(process.env.MOVES);
const stopIfDone = () => {
  if (moves_left === 0) process.kill(process.pid, 'SIGKILL');
};
files.rename = async (from, to) => {
  stopIfDone();
  await rename(from, to);
  moves_left -= 1;
  stopIfDone();
};
syncBuiltinESMExports();
