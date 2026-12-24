import type { TextStorage } from './text-storage';

export type KeptChoice<Value extends string> = ReturnType<typeof createKeptChoice<Value>>;

interface KeptChoiceOptions<Value extends string> {
  storage: TextStorage;
  key: string;
  /** What holds until the caregiver chooses. */
  first_value: Value;
  /** The choice a kept text stands for, or nothing when it is not one. */
  read: (text: string) => Value | undefined;
}

/** Something the caregiver chose on this device, kept in `storage`, and who wants to hear of it. */
export function createKeptChoice<Value extends string>({
  storage,
  key,
  first_value,
  read,
}: KeptChoiceOptions<Value>) {
  let value = first_value;
  const listeners = new Set<() => void>();

  function change(new_value: Value) {
    value = new_value;
    for (const listener of listeners) listener();
  }

  return {
    get: () => value,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async load(): Promise<void> {
      const kept = await storage.read(key).catch(() => null);
      change((kept === null ? undefined : read(kept)) ?? first_value);
    },
    /** Holds at once. A storage that fails only means choosing again next time. */
    async choose(new_value: Value): Promise<void> {
      change(new_value);
      await storage.write(key, new_value).catch(() => undefined);
    },
    /** Goes back to the first value and keeps nothing. */
    async forget(): Promise<void> {
      change(first_value);
      await storage.remove(key).catch(() => undefined);
    },
  };
}
