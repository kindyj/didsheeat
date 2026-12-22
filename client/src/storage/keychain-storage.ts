import {
  deleteItemAsync,
  getItemAsync,
  setItemAsync,
  WHEN_UNLOCKED_THIS_DEVICE_ONLY,
} from 'expo-secure-store';

import type { TextStorage } from './text-storage';

/** Not carried to a new iPhone by a backup: a session belongs to one device. */
const OPTIONS = { keychainAccessible: WHEN_UNLOCKED_THIS_DEVICE_ONLY };

/** The iPhone's keychain. A key may hold letters, digits, `.`, `-` and `_`. */
export const keychainStorage: TextStorage = {
  read: (key) => getItemAsync(key),
  write: (key, text) => setItemAsync(key, text, OPTIONS),
  remove: (key) => deleteItemAsync(key),
};
