import type { TextStorage } from '@/storage';

/** What the website asks of the browser it runs in. An iPhone app has none. */
export interface Browser {
  /** The scheme, host and port the page came from, with no slash at the end. */
  readonly origin: string;
  /** Kept for this tab only, until it is closed. */
  readonly tab_storage: TextStorage;
  /** Bytes nobody can guess. */
  randomBytes(count: number): Uint8Array;
  sha256(text: string): Promise<Uint8Array>;
  /**
   * What follows the `?` in the address, which is left without it, and its history entry too. The
   * router holds the parameters too, and writes addresses from them: have it forget them as well.
   */
  takeQuery(): URLSearchParams;
  /** Leaves the app for another site's page, in this tab. */
  leaveFor(address: string): void;
}
