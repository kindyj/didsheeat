import { RefusedError } from '@/api';
import type { TextStorage } from '@/storage';

const TOKENS_KEY = 'tokens_to_sign_out';

export type SignOuts = ReturnType<typeof createSignOuts>;

interface SignOutsOptions {
  storage: TextStorage;
  signOut: (token: string) => Promise<void>;
}

/** The sign-outs the server has not confirmed yet, kept in `storage` until it does. */
export function createSignOuts({ storage, signOut }: SignOutsOptions) {
  let is_sending = false;
  let last_change = Promise.resolve();

  // A token has no spaces in it.
  const read = async () => (await storage.read(TOKENS_KEY))?.split(' ') ?? [];

  /** One change at a time, since each reads what the one before wrote. */
  function change(edit: (tokens: string[]) => string[]): Promise<void> {
    const apply = async () => {
      const tokens = edit(await read());
      if (tokens.length === 0) await storage.remove(TOKENS_KEY);
      else await storage.write(TOKENS_KEY, tokens.join(' '));
    };
    last_change = last_change.then(apply, apply);
    return last_change;
  }

  return {
    add: (token: string) => change((tokens) => [...tokens, token]),

    /** Sends them in order. The first that fails, and those after it, wait for the next call. */
    async sendAll(): Promise<void> {
      if (is_sending) return;
      is_sending = true;
      try {
        for (let [token] = await read(); token !== undefined; [token] = await read()) {
          const sent_token = token;
          await signOut(sent_token).catch(acceptAlreadyEnded);
          await change((tokens) => tokens.filter((kept) => kept !== sent_token));
        }
      } catch {
        // Still kept, so there is nothing to report: the device is signed out either way.
      } finally {
        is_sending = false;
      }
    },
  };
}

function acceptAlreadyEnded(error: unknown): void {
  if (!(error instanceof RefusedError) || error.status !== 401) throw error;
}
