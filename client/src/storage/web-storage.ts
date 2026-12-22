import type { TextStorage } from './text-storage';

/** The browser's local storage. It is reached on each call, because a browser may refuse it. */
export const webStorage: TextStorage = {
  read: async (key) => localStorage.getItem(key),
  write: async (key, text) => localStorage.setItem(key, text),
  remove: async (key) => localStorage.removeItem(key),
};
