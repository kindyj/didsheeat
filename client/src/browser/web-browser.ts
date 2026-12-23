import type { Browser } from './browser';

/** The browser's globals are reached on each call: an iPhone app has none, and storage may refuse. */
export const webBrowser: Browser = {
  get origin() {
    return window.location.origin;
  },
  tab_storage: {
    read: async (key) => sessionStorage.getItem(key),
    write: async (key, text) => sessionStorage.setItem(key, text),
    remove: async (key) => sessionStorage.removeItem(key),
  },
  randomBytes: (count) => crypto.getRandomValues(new Uint8Array(count)),
  sha256: async (text) =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))),
  takeQuery() {
    const { pathname, search } = window.location;
    // The router keeps its own state on the entry.
    window.history.replaceState(window.history.state, '', pathname);
    return new URLSearchParams(search);
  },
  leaveFor: (address) => window.location.assign(address),
};
