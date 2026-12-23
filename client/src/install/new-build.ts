import type { ShellAnswer } from './shell-worker';

/** Tells an open app that the site has a newer build than the one it is running. */
export interface NewBuild {
  /** Has the browser keep the app shell, and asks which build is the newest. */
  watch(): void;
  /** Asks again. An installed app can stay open for weeks without loading its page. */
  check(): Promise<void>;
  isReady(): boolean;
  subscribe(listener: () => void): () => void;
  /** Loads the page again, which brings the newest build. */
  open(): void;
}

/** For the iPhone app, which is updated by the App Store, and for a site under development. */
export const NO_NEW_BUILD: NewBuild = {
  watch: () => undefined,
  check: async () => undefined,
  isReady: () => false,
  subscribe: () => () => undefined,
  open: () => undefined,
};

type Workers = Pick<ServiceWorkerContainer, 'register' | 'addEventListener' | 'controller'>;

interface NewBuildOptions {
  workers: Workers;
  /** What the open page says of its own build. */
  open_build: ShellAnswer;
  reload: () => void;
}

export function createNewBuild({ workers, open_build, reload }: NewBuildOptions): NewBuild {
  const listeners = new Set<() => void>();
  let is_ready = false;
  let registration: Promise<ServiceWorkerRegistration | undefined> | undefined;

  const askWhichBuild = () => workers.controller?.postMessage('which build');

  function hearAnswer(answer: unknown) {
    if (!isShellAnswer(answer)) return;
    // The worker that answers may be of an older build than the page: after a deploy the page comes
    // from the server at once, while the last build's worker stays until the new one has its files.
    is_ready =
      answer.built_at_ms > open_build.built_at_ms &&
      !answer.page_scripts.every((path) => open_build.page_scripts.includes(path));
    for (const listener of listeners) listener();
  }

  return {
    watch() {
      if (registration) return;
      workers.addEventListener('message', (event) => hearAnswer(event.data));
      workers.addEventListener('controllerchange', askWhichBuild);
      // A browser that refuses, as some do in a private window, still has the website.
      registration = workers
        .register('/app-shell-worker.js', { scope: '/', updateViaCache: 'none' })
        .catch(() => undefined);
      askWhichBuild();
    },
    async check() {
      // Fails without a connection. The next check asks again.
      await (await registration)?.update().catch(() => undefined);
      askWhichBuild();
    },
    isReady: () => is_ready,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    open: reload,
  };
}

function isShellAnswer(answer: unknown): answer is ShellAnswer {
  return (
    typeof answer === 'object' &&
    answer !== null &&
    'built_at_ms' in answer &&
    typeof answer.built_at_ms === 'number' &&
    'page_scripts' in answer &&
    Array.isArray(answer.page_scripts)
  );
}

/** When the open page was built, or not a number, which nothing is newer than, if it does not say. */
function readBuiltAtMs(): number {
  const tag = document.querySelector('meta[name="built-at-ms"]');
  return Number(tag?.getAttribute('content') || NaN);
}

/** What this device can say of new builds, given its `Platform.OS`. */
export function newBuildFor(platform: string): NewBuild {
  const is_installable =
    platform === 'web' &&
    process.env.NODE_ENV === 'production' &&
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator;
  if (!is_installable) return NO_NEW_BUILD;
  return createNewBuild({
    workers: navigator.serviceWorker,
    open_build: {
      built_at_ms: readBuiltAtMs(),
      page_scripts: Array.from(document.scripts, ({ src }) => new URL(src, location.href).pathname),
    },
    reload: () => location.reload(),
  });
}
