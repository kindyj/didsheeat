# Did She Eat

Tracks a baby's feedings, breast pumping, wet and dirty diapers, and weigh-ins, for the website didsheeat.com and an iPhone app. A public product with open sign-up. The repository is public: nothing secret or personal goes in a file, a commit message, a branch name or an issue.

The architecture and the owner's decisions are in `docs/decisions/0001-architecture.md`. Read it before designing anything. A new decision gets its own numbered file beside it. Read `GOTCHAS.md` before acting: it lists traps already hit here. The slice to copy for a new feature is in `docs/examples/README.md`.

## Stack

- One npm workspace repo, TypeScript `strict` everywhere, Node 26. The host still runs Node 22, so the code runs on 22.18 too.
- `client/`: Expo (React Native) with Expo Router. Its web export is the website. One codebase for both: never add a web-only front end or a separate native app. iPhone only for now; Android is left for later.
- `server/`: Express on Node's built-in SQLite (`node:sqlite`). It serves the API and the client's web export.
- `shared/`: zod schemas and the types inferred from them. Client and server both import from here; neither declares an API shape of its own.

## Conventions

- **Organised by feature.** `feedings/`, `pumpings/`, `diapers/`, `weigh-ins/`, `babies/`, `households/`, `auth/` on both sides. A feature folder owns its routes, queries, tests and screens. No `controllers/`, `services/`, `models/` or `utils/` folders.
- **Files stay short:** aim for 200 lines, never past 400.
- **All I/O sits behind an interface:** the database, the clock, mail, and the client's one `api` module. Business logic takes these as arguments and never calls `fetch`, `Date.now()` or SQLite directly.
- **One word per concept,** the same in the schema, the API and the screens. The words are in `GLOSSARY.md`.
- **A number carries its unit in its name:** `volume_ml`, `weight_grams`, `duration_secs`. Storage is metric integers; ounces and pounds exist only at the screen.
- **A boolean is an unnegated predicate:** `is_wet`, `has_ended`.
- **An entry's id is made on the device** (UUID), and every write is idempotent: sending the same entry twice leaves one row. The client's planned outbox (#43), which is not built yet, depends on it.
- **An entry stores a UTC instant and the device's offset in minutes.** The server never decides what day it is for a caregiver.
- **Every query on a household's data filters by the signed-in household.** `server/src/households/isolation.test.ts` proves one household cannot read or change another's: add a row to `SEEDS` for each new table and to `ROUTES` for each new route.
- **A table of entries cascades on delete from `households`, never from `caregivers`.** The column saying who logged an entry is nullable with `ON DELETE SET NULL`. Deleting an account (Apple requires it in the app) deletes the account's own rows, such as sessions, which cascade from `caregivers`; the household's entries stay, with no author, unless the household itself is deleted with its last caregiver.
- **Deleting one entry erases its contents in the same write and keeps a marker:** its id, household and baby keys, `updated_at_ms`, `is_deleted` and `change_number`. Every other column is set to null, there is no undo, and a later edit does not bring it back. The reasons are in `docs/decisions/0002-entries.md`.
- **Sign-in is a bearer token, never a cookie.** Only the token's hash is stored. A route that needs a caregiver is wrapped in `signedIn` from `server/src/auth/index.ts`.
- **The schema changes only by adding to the end of `MIGRATIONS`** in `server/src/migrations.ts`. A migration that has reached the live site is never edited: the server counts the ones a database has had.
- **Check a row again after an `await`.** What was read before it may be gone, so the write that follows re-reads it inside `database.transaction`, which is synchronous and never waits.
- **Tests come before the implementation,** and a change is one feature slice.

## Prohibited

- `any`, `@ts-ignore`, `eslint-disable`, or a skipped or weakened test.
- Placeholder names outside a short local scope: `data`, `info`, `temp`, `result`, `utils`, `manager`, `process`, `handle`.
- A function named like a read (`get*`, `find*`, `calc*`) that writes or sends.
- Analytics, trackers or any third-party SDK that sees a family's entries. This is a child's health data.
- Real names, real babies or real entries in tests, seeds, screenshots or prompts. Synthetic data only.
- A new dependency the issue can be done without, unless the owner approved it. A worker may add a package the issue cannot be done without; the pull request then needs two independent reviews, and its body gives the package name, maintainer, last publish date and known vulnerabilities. Before adding or proposing one, check these on the npm registry. Client packages go in with `npx expo install`.
- A `TODO`, `FIXME` or "for now" comment. File an issue instead.
- A GitHub Action or Docker image referenced by a tag. Pin the full commit SHA or digest.
- Creating or editing `ios/` or `android/` by hand. They are generated; configure native behaviour in `client/app.json`.

## Commands

Run from the repository root.

- `npm test` runs the tests in `tooling/` that prove the lint and import rules fire, then every workspace's tests.
- `npm run typecheck` runs `tsc --noEmit` in every workspace.
- `npm run lint` runs the check on the standard-owned files, eslint, the formatter check and the import-boundary check.
- `npm run build:web` exports the client to `client/dist`, which the server serves, and writes the service worker there.
- `npm run icons --workspace client` draws the website's icons again after a change to `client/assets/app-icon.svg`.
- `npm run format` rewrites files the way the formatter check wants them.
- `npm start` runs the server on port 3000 and reads `.env` if present. `.env.example` lists every setting.

All four checks must be clean before a change is done.

## Where the owner must write or approve

Auth, anything that reads or deletes personal data, and hosting or DNS are no-go zones for unreviewed AI work: a pull request touching `auth/`, account deletion, household isolation, `azure/` or `scripts/deploy*` gets a second independent review and says so in its body.

## Risks stay in a private register, out of this repository

Everything attached to this repository is public: issues, pull request titles and bodies, review comments, commit messages, branch names, docs, code comments and test names.

- **The test for what is sensitive:** could a stranger use the description to abuse the site, cost the owner money or reach someone else's data? If yes, it is a risk and stays private. If no, it is an ordinary bug or feature and goes on the board. When unsure, treat it as a risk.
- **Risks and edge-case risks live in `risk-register.md`** in the private repository `kindyj/didsheeat-private`, checked out beside this one at `../didsheeat-private`. Read it before reviewing a pull request or filing anything about security or abuse. A risk listed there is not a finding unless the change makes it worse.
- **A newly found risk becomes a register row, not an issue,** as it arises. It becomes a board issue only when the owner says it is to be worked on, and that issue, branch and pull request have neutral names and say what to build, not how the gap is used.
- **Never describe a weakness publicly until its fix is deployed.**
- **A reviewer returns security findings to the session that launched it,** which records them in the register. The public comment carries the verdict and only what is safe to publish.
- **If the register is not on the machine, stop and say so.**

## Expo

- **Before using an Expo or Expo Router API, read the docs for the installed SDK** (docs index: https://docs.expo.dev/llms.txt). Expo renames and removes APIs every release, so remembered usage is often wrong.

## Hosting and deploys

`docs/hosting.md` describes the host, its settings and how a deploy works. Read it before touching Azure, DNS, an app setting or a deploy. `scripts/deploy.sh` is the only way to deploy, and `azure/origin-access.json` holds the access rules. **The daily manager agent deploys a waiting merge unattended, once its conditions are met. No changed file makes it wait for the owner. Every other deploy needs the owner's approval first.** A run that merged nothing may still deploy. After a failed deploy the manager pages the owner, reads the deploy logs, fixes the cause through a normal reviewed pull request and deploys again. It may retry once when the host did not answer. It never restarts the app, rolls back or changes a setting. What is live is read from the deployed commit and its ancestry, never from timestamps. The conditions are in `docs/hosting.md`, "Unattended deploys", read at the commit that is live.
