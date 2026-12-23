/**
 * The website's service worker. It keeps the app shell of one build, so that the app opens on a
 * poor connection, and nothing else: it stores files only as it is installed, from a list made with
 * the build, and leaves every request to `/api/` to the browser. `write-shell-worker.ts` turns this
 * file into `app-shell-worker.js`, so it may import nothing.
 */

/** The files of one build, as listed by `write-shell-worker.ts`. */
export interface Shell {
  /** When the build was made. Its page says the same, in `<meta name="built-at-ms">`. */
  built_at_ms: number;
  /** Their paths on the site, `/` for the page. */
  files: string[];
  /** Those of the files that the page itself names. A change to any screen changes these. */
  page_scripts: string[];
  /** Addresses whose page must come from the server itself. The worker does not answer them. */
  server_pages: string[];
}

/** What the worker answers a page that asks which build it keeps. */
export type ShellAnswer = Pick<Shell, 'built_at_ms' | 'page_scripts'>;

interface Lifetime {
  waitUntil(work: Promise<unknown>): void;
}

interface PageRequest extends Lifetime {
  request: Request;
  respondWith(answer: Promise<Response>): void;
}

interface PageQuestion extends Lifetime {
  source: { postMessage(answer: ShellAnswer): void } | null;
}

/** As much of a service worker's global scope as this uses. TypeScript's own needs a second project. */
export interface WorkerScope {
  location: { origin: string };
  caches: CacheStorage;
  clients: { claim(): Promise<void> };
  fetch(request: Request): Promise<Response>;
  setTimeout(callback: () => void, delay_ms: number): unknown;
  skipWaiting(): Promise<void>;
  addEventListener(type: 'install' | 'activate', listener: (event: Lifetime) => void): void;
  addEventListener(type: 'fetch', listener: (event: PageRequest) => void): void;
  addEventListener(type: 'message', listener: (event: PageQuestion) => void): void;
}

const CACHE_PREFIX = 'app-shell-';
/** How long a page may take to come from the network before the kept one is shown. */
const PAGE_WAIT_MS = 4000;

export function startShellWorker(worker: WorkerScope, shell: Shell): void {
  const cache_name = CACHE_PREFIX + shell.built_at_ms;

  worker.addEventListener('install', (event) => event.waitUntil(keepShell()));
  worker.addEventListener('activate', (event) => event.waitUntil(takeOver()));
  worker.addEventListener('message', ({ source }) =>
    source?.postMessage({ built_at_ms: shell.built_at_ms, page_scripts: shell.page_scripts }),
  );
  worker.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET' || request.headers.has('authorization')) return;
    const { origin, pathname } = new URL(request.url);
    // The server matches a path in any case, so this does too.
    if (origin !== worker.location.origin || /^\/api(\/|$)/i.test(pathname)) return;
    // It matches one with a slash at its end too.
    if (shell.server_pages.includes(pathname.toLowerCase().replace(/\/+$/, ''))) return;
    if (request.mode === 'navigate') event.respondWith(openPage(request));
    else if (isShellFile(pathname)) event.respondWith(openFile(request, pathname));
  });

  /** Keeps every file or, when one is missing, nothing: the build before then stays in use. */
  async function keepShell() {
    const cache = await worker.caches.open(cache_name);
    try {
      // Asked for again even when the browser holds a copy, which may be of another build.
      const requestFor = (path: string) =>
        new Request(new URL(path, worker.location.origin), { cache: 'no-cache' });
      await cache.addAll(shell.files.map(requestFor));
      const page = await (await cache.match('/'))?.text();
      if (!page?.includes(`content="${shell.built_at_ms}"`)) {
        throw new Error('The page is of another build than this worker.');
      }
    } catch (error) {
      await worker.caches.delete(cache_name);
      throw error;
    }
    await worker.skipWaiting();
  }

  /**
   * The build before this one stays until the next, because a page of it may still be open and
   * loads the script of a screen when it first shows it. The server no longer has those scripts.
   */
  async function takeOver() {
    const older = (await shellNames()).filter((name) => name !== cache_name);
    await Promise.all(older.slice(0, -1).map((name) => worker.caches.delete(name)));
    await worker.clients.claim();
  }

  /** The names of the kept builds, the oldest first. */
  async function shellNames() {
    return (await worker.caches.keys()).filter((name) => name.startsWith(CACHE_PREFIX));
  }

  /** Expo puts a build's scripts and pictures in these two folders, with a hash in each name. */
  function isShellFile(pathname: string) {
    return /^\/(_expo|assets)\//.test(pathname) || shell.files.includes(pathname);
  }

  async function openFile(request: Request, pathname: string) {
    return (await findKept(pathname)) ?? worker.fetch(request);
  }

  /** The page from the server, so that a new build is seen at once, else the kept one. */
  async function openPage(request: Request) {
    const from_server = worker.fetch(request);
    const too_long = new Promise<undefined>((resolve) => {
      worker.setTimeout(() => resolve(undefined), PAGE_WAIT_MS);
    });
    const in_time = await Promise.race([from_server.catch(() => undefined), too_long]);
    return in_time ?? (await findKept('/')) ?? from_server;
  }

  /** A kept file, this build's first. A browser that cannot read its cache still has the network. */
  async function findKept(path: string): Promise<Response | undefined> {
    try {
      const names = [cache_name, ...(await shellNames()).reverse()];
      for (const name of path === '/' ? [cache_name] : names) {
        const kept = await worker.caches.match(path, { cacheName: name, ignoreVary: true });
        if (kept) return kept;
      }
    } catch {
      return undefined;
    }
    return undefined;
  }
}
