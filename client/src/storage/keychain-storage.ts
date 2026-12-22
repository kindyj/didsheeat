import { deleteItemAsync, getItemAsync, setItemAsync } from 'expo-secure-store';

import type { TextStorage } from './text-storage';

/** The iPhone's keychain. A key may hold letters, digits, `.`, `-` and `_`. */
export const keychainStorage: TextStorage = {
  read: (key) => getItemAsync(key),
  write: (key, text) => setItemAsync(key, text),
  remove: (key) => deleteItemAsync(key),
};
