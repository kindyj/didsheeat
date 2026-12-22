/** One of the public keys Google signs id tokens with: an RSA key, for RS256. */
export interface GoogleKey {
  kid: string;
  n: string;
  e: string;
}

/** What the server asks Google while somebody signs in. A failure to reach Google is thrown. */
export interface Google {
  /** The website's client id at Google. An id token must be made out to it. */
  readonly client_id: string;
  /** Trades the code a browser brought back for an id token, or undefined if Google refuses it. */
  exchangeCode(grant: {
    code: string;
    code_verifier: string;
    redirect_uri: string;
  }): Promise<string | undefined>;
  /** The keys Google signs with now, and for how long it lets them be kept. */
  fetchKeySet(): Promise<{ keys: GoogleKey[]; max_age_secs: number }>;
}
