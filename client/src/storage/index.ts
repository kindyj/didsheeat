import { keychainStorage } from './keychain-storage';
import type { TextStorage } from './text-storage';
import { webStorage } from './web-storage';

export { keychainStorage, webStorage, type TextStorage };

/** Where a device keeps its tokens, given its `Platform.OS`. */
export function storageFor(platform: string): TextStorage {
  return platform === 'web' ? webStorage : keychainStorage;
}
