/** Stands in for `expo-secure-store` under tsconfig.test.json: a map in place of the keychain. */
export const keychain_stub = new Map<string, { text: string; options?: unknown }>();

export const WHEN_UNLOCKED_THIS_DEVICE_ONLY = 'WHEN_UNLOCKED_THIS_DEVICE_ONLY';

export const getItemAsync = async (key: string) => keychain_stub.get(key)?.text ?? null;
export const setItemAsync = async (key: string, text: string, options?: unknown) =>
  void keychain_stub.set(key, { text, options });
export const deleteItemAsync = async (key: string) => void keychain_stub.delete(key);
