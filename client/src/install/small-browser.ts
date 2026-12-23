import { startShellWorker, type Shell, type WorkerScope } from './shell-worker';

type Listener = (event: never) => void;
type Site = Record<string, string>;

const ORIGIN = 'https://site.example.test';

/** For tests: as much of a browser as a service worker needs: its caches, its events and a network. */
export function smallBrowser() {
  const stored = new Map<string, Map<string, Response>>();
  const pathOf = ({ url }: { url: string }) => new URL(url).pathname;
  const waits: { callback: () => void; delay_ms: number }[] = [];
  /** What workers asked of the browser as they were installed and took over. */
  const asked: string[] = [];
  const network = { site: {} as Site, is_down: false, is_slow: false, sent: [] as string[] };

  async function send(path: string): Promise<Response> {
    network.sent.push(path);
    if (network.is_slow) await new Promise<void>(() => undefined);
    if (network.is_down) throw new TypeError('Failed to fetch');
    const words = network.site[path];
    return new Response(words ?? 'Not found.', { status: words === undefined ? 404 : 200 });
  }

  function openCache(name: string) {
    const files = stored.get(name) ?? new Map<string, Response>();
    stored.set(name, files);
    return {
      match: async (path: string) => files.get(path)?.clone(),
      async addAll(requests: Request[]) {
        asked.push(...new Set(requests.map(({ cache }) => `files with ${cache}`)));
        const answers = await Promise.all(requests.map((request) => send(pathOf(request))));
        if (answers.some(({ ok }) => !ok)) throw new TypeError('Request failed');
        answers.forEach((answer, index) => {
          const request = requests[index];
          if (request) files.set(pathOf(request), answer);
        });
      },
    };
  }

  const caches = {
    open: async (name: string) => openCache(name),
    keys: async () => [...stored.keys()],
    delete: async (name: string) => stored.delete(name),
    match: async (path: string, { cacheName }: { cacheName: string }) =>
      stored.get(cacheName)?.get(path)?.clone(),
  };

  /** Starts a build's worker. Its events are sent with the functions returned. */
  function startWorker(shell: Shell) {
    const listeners = new Map<string, Listener>();
    const scope = {
      location: { origin: ORIGIN },
      caches,
      clients: { claim: async () => void asked.push('claim') },
      fetch: (request: Request) => send(pathOf(request)),
      setTimeout: (callback: () => void, delay_ms: number) => waits.push({ callback, delay_ms }),
      skipWaiting: async () => void asked.push('skipWaiting'),
      addEventListener: (type: string, listener: Listener) => listeners.set(type, listener),
    };
    startShellWorker(scope as unknown as WorkerScope, shell);
    const emit = (type: string, event: object) => listeners.get(type)?.(event as never);

    async function live(type: 'install' | 'activate') {
      let work: Promise<unknown> = Promise.resolve();
      emit(type, { waitUntil: (promise: Promise<unknown>) => (work = promise) });
      await work;
    }
    return {
      install: () => live('install'),
      activate: () => live('activate'),
      /** What the worker answers a request with, or nothing when it leaves it to the browser. */
      ask(path: string, { mode = 'cors', method = 'GET', headers = {}, origin = ORIGIN } = {}) {
        let answer: Promise<Response> | undefined;
        const request = { url: origin + path, mode, method, headers: new Headers(headers) };
        emit('fetch', { request, respondWith: (reply: Promise<Response>) => (answer = reply) });
        return answer;
      },
      whichBuild() {
        const answers: unknown[] = [];
        emit('message', { source: { postMessage: (answer: unknown) => answers.push(answer) } });
        return answers;
      },
    };
  }

  return {
    asked,
    network,
    startWorker,
    /** Lets the waits run out that are no longer than this. */
    passWaits: (passed_ms: number) =>
      waits.forEach(({ callback, delay_ms }) => delay_ms <= passed_ms && callback()),
    /** What is stored: each cache by name, with the paths in it. */
    storedPaths: () =>
      Object.fromEntries([...stored].map(([name, files]) => [name, [...files.keys()].sort()])),
  };
}
