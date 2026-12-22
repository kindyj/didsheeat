import type { TextStorage } from '@/storage';

export type SessionStatus = 'loading' | 'signed_in' | 'signed_out';

const TOKEN_KEY = 'session_token';

export type Session = ReturnType<typeof createSession>;

/** This device's session: its token, kept in `storage`, and who wants to know when it changes. */
export function createSession(storage: TextStorage) {
  let status: SessionStatus = 'loading';
  let token: string | undefined;
  const listeners = new Set<() => void>();

  function change(new_token: string | undefined) {
    token = new_token;
    status = new_token === undefined ? 'signed_out' : 'signed_in';
    for (const listener of listeners) listener();
  }

  return {
    getStatus: () => status,
    getToken: () => token,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    /** Reads the token kept by an earlier visit. One that cannot be read means signing in again. */
    async load(): Promise<void> {
      const kept_token = await storage.read(TOKEN_KEY).catch(() => null);
      change(kept_token ?? undefined);
    },

    async start(new_token: string): Promise<void> {
      await storage.write(TOKEN_KEY, new_token);
      change(new_token);
    },

    /**
     * Forgets a token the server refused, or the caregiver is done with. Another tab, or a newer
     * sign-in here, may have replaced it since: that one stays. The caregiver is signed out here first, so a
     * storage that fails cannot prevent it.
     */
    async end(ended_token = token): Promise<void> {
      if (token === ended_token) change(undefined);
      if ((await storage.read(TOKEN_KEY)) === ended_token) await storage.remove(TOKEN_KEY);
    },
  };
}
