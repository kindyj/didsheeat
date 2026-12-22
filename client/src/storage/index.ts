import { keychainStorage } from './keychain-storage';
import type { TextStorage } from './text-storage';
import { webStorage } from './web-storage';

export { createKeptChoice, type KeptChoice } from './kept-choice';
export { keychainStorage, webStorage, type TextStorage };

/** Where a device keeps its tokens and the caregiver's choices, given its `Platform.OS`. */
export function storageFor(platform: string): TextStorage {
  return platform === 'web' ? webStorage : keychainStorage;
}
