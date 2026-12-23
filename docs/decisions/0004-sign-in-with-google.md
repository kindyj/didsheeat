# Signing in with Google

Issue #39. The website has it first.

## Decided by Josh (2026-12-22)

- **Where first: "Website first".** The iPhone app keeps email and password until a later change adds Google and Sign in with Apple together.
- **An address that already has a password account: "Sign into that account".** Only when Google says the address is verified, and only an account whose email was confirmed. A sign-up that was never confirmed is not an account.
- **A caregiver who signed up with Google and wants a password: "Yes, by reset email".** Until then, signing in with a password answers as a wrong password does.
- **When Google sign-in joins an existing password account: "Drop password, end sessions, email".** Decided after the server half was built (issue #64).

## How that is built

The authorization code flow, with PKCE, a nonce and the client secret, per [1], [2] and [3].

1. The website makes a `state`, a `nonce` and a `code_verifier` for one trip, keeps them in the browser tab, and sends the browser to Google asking for `openid email` and nothing more.
2. Google sends the browser back to `/google-sign-in` with a `code` and the `state`. The page checks the `state` and sends `{ code, code_verifier, nonce }` to `POST /api/sign-in/google`.
3. The server trades the code with Google for an id token, naming its own return address (`PUBLIC_URL` and `/google-sign-in`), never one from the request.
4. The server checks the id token, finds or adds the caregiver, and answers what `POST /api/sign-in` answers: a bearer token whose hash alone is stored.

- **No Google script runs in the app's pages,** and there is no cookie and no new package.
- **What is checked in the id token:** an RS256 signature by a key in Google's key set, `iss`, `aud`, `exp`, `iat` (at most a minute ahead), `nonce`, `sub`, `email` and `email_verified`. It is checked although it comes straight from Google. The rules are in `server/src/auth/google-id-token.ts`, per [2], [4] and [5].
- **Every refusal gets the same answer.** The log names the claim that was wrong and never what it held.
- **Google's addresses are fixed in `server/src/ports/google-http.ts`,** the one file that reaches Google. Each request has a time limit and follows no redirect.
- **The key set is kept in memory** for as long as Google's answer allows, a day at most, and asked for at most once a minute.
- **What is stored of a Google account is its id and its address.** The access token that comes with the id token is dropped unread, so there is nothing to revoke when an account is deleted.
- **A caregiver is found by the Google account's id (`sub`) first,** per [5] and [6], so a changed address at Google changes nothing here.
- **A caregiver without a password has the hash of one that nobody was given.** The column stays required, and checking a password takes the same work.
- **Making or joining an account with Google ends the unconfirmed sign-ups for its address,** in the same transaction.
- **Joining an existing account ends its password and its sessions,** in the transaction that stores the Google identity, per [7]. The password's hash is replaced by one of the kind above, every session of that caregiver is deleted, and then the new session starts. Nobody else in the household is affected.
- **Joining is followed by a mail to the account's address,** once the transaction has committed. It says that Google sign-in was added, that the old password no longer works and other devices were signed out, how to set a new password, and where to write if it was somebody else. It holds no link. Signing in does not wait for it, and one that cannot be sent is logged and undoes nothing.
- **A later sign-in with the same Google account changes nothing and mails nothing.** A new account made with Google mails nothing either.
- **A Google account belongs to one caregiver, and a caregiver has one at most.** The table's keys enforce both.
- **Signing in with a password and with Google spend one allowance** of attempts for each network.
- **It is off until `GOOGLE_CLIENT_ID` is set:** the route then answers 404. See `docs/hosting.md`.

## The website's half

- **The website asks the server for the client id:** `GET /api/sign-in/google` answers it, or null while this is off, and the button is then not shown. So one setting turns both halves on, and no build holds the id. The answer is public and costs no query, so it has no attempt limit.
- **`client/src/browser/` is the port for the browser:** random bytes, SHA-256, the tab's storage, the address, and leaving for another site. The iPhone app has none, so it has no button.
- **The return page takes the query out before anything else,** whether or not it goes on: out of the tab's address, its history entry and the router's state.
- **The app asks Google to show the account chooser,** with `prompt=select_account`, per [2].
- **The three secrets of a trip are removed as they are read,** so they serve once at most, however the trip ends.
- **The return page is served with `Referrer-Policy: no-referrer`,** so no request it makes names its address, per [1] and RFC 9700, section 4.2.4 [3].
- **The button follows Google's branding guidelines [8]** with Google's own logo file, unchanged, served by us as `client/public/google-g.png`. Its words are in the device's font and not Google Sans, which would be one more file for everybody to load.

## Where this is narrower than the decision

- **An existing account is joined only when Google runs the mailbox:** an address ending in `@gmail.com`, or an id token with `hd`, per [5]. For any other address that already has an account the answer is 409, asking for the password. Such an address can still start a new account with Google.
- **Setting a password through the reset email removes the Google identity,** as it already ended every session, per [7]. An address whose mailbox Google runs joins again at the next sign-in with Google, which is a join like the first: it ends that password, and mails the notice. Any other address signs in with its new password from then on.

## Sources, all read on 2026-12-22

- [1] https://developers.google.com/identity/protocols/oauth2/javascript-implicit-flow and https://developers.google.com/identity/protocols/oauth2/web-server
- [2] https://developers.google.com/identity/openid-connect/openid-connect and https://accounts.google.com/.well-known/openid-configuration
- [3] RFC 9700, sections 2.1.1, 2.1.2 and 4.5.3: https://www.rfc-editor.org/rfc/rfc9700
- [4] OpenID Connect Core, section 3.1.3.7: https://openid.net/specs/openid-connect-core-1_0.html#IDTokenValidation
- [5] https://developers.google.com/identity/gsi/web/guides/verify-google-id-token
- [6] https://developers.google.com/identity/siwg/best-practices
- [7] Sudhodanan and Paverd, 2022, section 6.2: https://arxiv.org/abs/2205.10174
- [8] https://developers.google.com/identity/branding-guidelines, whose logo file is https://developers.google.com/static/identity/images/g-logo.png
