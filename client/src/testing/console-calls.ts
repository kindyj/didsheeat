// Without `timeStamp`, which React calls to mark the profiler's timeline, not the console.
const CONSOLE_WRITERS = [
  ...['log', 'info', 'debug', 'warn', 'error', 'trace', 'assert', 'dir', 'dirxml', 'table'],
  ...['group', 'groupCollapsed', 'count', 'time', 'timeEnd', 'timeLog'],
];

/** Runs a step, and gives the names of the console's writers that were called meanwhile. */
export async function consoleCallsDuring<Outcome>(step: () => Promise<Outcome>) {
  const own = { ...console };
  const called: string[] = [];
  for (const name of CONSOLE_WRITERS) {
    Object.assign(console, { [name]: () => void called.push(name) });
  }
  try {
    return { outcome: await step(), called };
  } finally {
    Object.assign(console, own);
  }
}
