import type { Browser } from './browser';
import { webBrowser } from './web-browser';

export { webBrowser, type Browser };

/** The browser the app runs in, given its `Platform.OS`, or nothing in an iPhone app. */
export function browserFor(platform: string): Browser | undefined {
  return platform === 'web' ? webBrowser : undefined;
}
