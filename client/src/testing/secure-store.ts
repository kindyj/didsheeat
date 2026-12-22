/** Stands in for `expo-secure-store` under tsconfig.test.json: a map in place of the keychain. */
export const keychain_stub = new Map<string, string>();

export const getItemAsync = async (key: string) => keychain_stub.get(key) ?? null;
export const setItemAsync = async (key: string, text: string) => void keychain_stub.set(key, text);
export const deleteItemAsync = async (key: string) => void keychain_stub.delete(key);
