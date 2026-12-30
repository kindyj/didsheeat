# Did She Eat: architecture plan

Checked before writing: `didsheeat.com` already uses Cloudflare nameservers; the shared plan `asp-certdrill` is B2, Linux, Central US; no `didsheeat` repo exists; PlannedPlates (Expo SDK 58 + Node + SQLite, same host) is the closest model; rubric is v3.1.4, 99 points.

## Shape

- One npm workspace repo, TypeScript strict everywhere: `client/` (Expo SDK 58, Expo Router; its web export is the website), `server/` (Node 22 + Express + built-in SQLite), `shared/` (zod schemas and types both sides import).
- The server serves the API and the web export from one Azure web app, as PlannedPlates does.
- Unlike PlannedPlates, the server is TypeScript and split by feature, because the rubric scores that and it is cheap only on day one.
- Feature folders on both sides: `feedings/`, `pumpings/`, `diapers/`, `weigh-ins/`, `babies/`, `households/`, `auth/`. Each owns its routes, queries, tests and screens.
- All I/O behind interfaces: database, clock, mail, and the client's one `api` module. Business logic never touches them directly.

## Domain model

- Household → caregivers (several share one) → babies (several allowed, for twins and siblings).
- Feeding: breast (side, duration) or bottle (contents, `volume_ml`). Pumping: `volume_ml` per side, duration. Diaper: wet, dirty or both. Weigh-in: `weight_grams`.
- Stored metric as integers with the unit in the name; shown as oz and lb/oz by a household setting.
- Every entry stores a UTC instant plus the device's offset, so "today" is the caregiver's day.
- A running timer (nursing, pumping) is a server row with `started_at`, so it survives closing the app and both parents see it.
- Every entry gets its id on the device, and writes are idempotent. The client is to keep an outbox, so a 3 a.m. entry on bad Wi-Fi is kept and sent later, never doubled. That outbox is planned (#43) and not built.

## Accounts and privacy

- Email and password, bearer token (same routes for site and app), email confirmation through Resend, in-app account deletion that cascades (Apple requires it).
- Invite a partner or sitter by email into the household.
- This is a child's health data: no analytics, no third-party SDKs, a privacy policy page, and App Store privacy labels to match.

## Rubric, built in from the first commit

- D1: `CLAUDE.md` (stack, conventions, prohibited patterns, commands), `docs/decisions/` ADRs for each choice above, `docs/examples/` with one golden feature slice, `GOTCHAS.md`, board, and an `/architecture` page in the app generated from source with file references.
- D2: 400-line cap and banned placeholder names as lint errors; `GLOSSARY.md` so one word per concept holds from schema to screen.
- D3: tests written before the implementation, one slice per task; dependency adds need your approval.
- D4, as required CI checks on a protected `main`: CodeQL or Semgrep, dependency-cruiser boundaries, gitleaks (pre-commit and CI), dependency review, eslint + prettier + `tsc`, all actions pinned by SHA.
- D5: no-go zones in `CLAUDE.md` (auth, personal data, infrastructure), synthetic seed data only, deny rules keeping `.env` and keys out of the agent's reach, review tiers.
- D6: PR template carrying the review checklist, `ai-assisted` label, a PR must link an issue.
- Then run `/ai-coding-audit` once the first slice merges, to get a real score.

## Risk register

- Private repo `kindyj/didsheeat-private`, checked out at `D:\Projects\didsheeat-private`, holding `risk-register.md` in the PlannedPlates format.
- Every risk or edge-case risk found while building becomes a row there marked "Not ruled on by Josh", never a public issue. Ordinary bugs and features go on the board.

## Hosting, DNS, iPhone

- Azure web app `didsheeat` in a new resource group `didsheeat`, on `asp-certdrill`, with `/home/data` SQLite (`SQLITE_JOURNAL=DELETE`), origin locked to Cloudflare, and a database backup from day one (the other apps still lack one).
- Cloudflare records: TXT `asuid` with the app's verification id; proxied CNAME at the root to `didsheeat.azurewebsites.net`; proxied `www` redirecting to the root; later Resend's DKIM, SPF and MX on `mail.didsheeat.com`, DNS only.
- I drive Chrome for Cloudflare once the web app exists, since the TXT value comes from it. I will show you the records before saving them.
- iPhone: EAS cloud builds (this PC is Windows), bundle id `com.didsheeat.app`, TestFlight first. You will need to sign in to Expo and Apple once when prompted.

## Order of work

1. Repos (public `kindyj/didsheeat`, private register), board, `.gitignore`, `CLAUDE.md`, ADRs, CI gates, INDEX.md entry. No feature code.
2. Azure web app with a placeholder page, then Cloudflare DNS, then origin lock; confirm https://didsheeat.com answers.
3. Accounts and households slice, tests first.
4. Feedings, then diapers, pumpings, weigh-ins, one slice per PR.
5. Home screen ("last fed 2h 10m ago, left side"), day timeline, `/architecture` page.
6. Deploy, backup check, EAS build to TestFlight, rubric audit.

## Decided by Josh (2026-12-22)

- License: AGPL-3.0.
- Sign-up is open to anyone from day one.
- The offline outbox is in the first version. As of 2026-12-29 it is planned (#43) and not built: decision `0003-client-screens.md` has the first version ship online-only.
- Android is left for later.
