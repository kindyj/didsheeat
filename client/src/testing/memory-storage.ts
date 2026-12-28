import type { TextStorage } from '@/storage';

/** Kept in a map a test can look into, and hand to a second session as if the app restarted. */
export function memoryStorage(texts = new Map<string, string>()): TextStorage {
  return {
    read: async (key) => texts.get(key) ?? null,
    write: async (key, text) => void texts.set(key, text),
    remove: async (key) => void texts.delete(key),
  };
}

/** Of a caregiver who chose ounces and pounds on this device. */
export function ouncesStorage(): TextStorage {
  return memoryStorage(new Map([['display_units', 'us']]));
}
