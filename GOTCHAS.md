# Gotchas

Traps already hit in this repository. Read before acting; add one as a rule, then the reason.

- **Changing `overrides` in `package.json`: delete `package-lock.json` and every `node_modules`, then `npm install`.** With a lockfile present npm keeps the old version and reports it as `invalid`. Confirm with `npm ls <package>`. (npm 10.9)
- **The `overrides` on `plist` and `minimatch` replace vulnerable versions that Expo's build tools ask for.** Dependency review blocks a pull request without them. When upgrading Expo, remove them and run `npm audit`; put back only what it still reports.
- **Import a file in `server/` or `shared/` with its `.ts` extension, never `.js`.** Metro bundles `shared/` from source and does not map `./health.js` to `health.ts`.
- **Send a file with `response.sendFile(name, { root })`, not an absolute path.** Express answers 404 for an absolute path with a dot folder anywhere in it, and a Claude Code worktree lives under `.claude/`.
- **Run `npm run build:web` before `npm start`, and restart the server after building again.** It reads `client/dist/index.html` once as it starts, and does not start without it.
- **Keep `web.output` in `client/app.json` at `single`.** The Expo template's `server` output puts no `index.html` at the top of `client/dist`, which is the file the server sends for every screen.
- **A column or property may not be named `data`, `info`, `temp`, `result`, `utils`, `manager`, `process` or `handle` either.** `id-denylist` reports object keys as well as variables. Reading `reply.data` from a library is allowed; rename it when destructuring.
- **An agent cannot open `.env.example` with its file tools.** The deny rule for `.env.*` in `.claude/settings.json` covers it. The settings are defined in `server/src/settings.ts`.
- **Git hooks are set for the whole clone.** `npm install` in one worktree writes `core.hooksPath` for all of them, and a commit then needs `gitleaks` on the PATH.
- **Lint reads names, not values, so some ways around the I/O rules pass it.** Watch for these in review: a renamed global (`const D = Date; D.now()`), a name built at run time (`globalThis[name]`), `process.hrtime()`, `navigator.sendBeacon()`, starting another program, and a dependency that does the I/O itself. When adding a package that makes network calls, add its name to `NETWORK.modules` in `eslint.config.js`.
- **Call `request.get(name)` on the request; never destructure `get` from it.** Express reads the headers through `this`, so a detached `get` throws.
- **`database.run` runs only the first statement in its text.** Use `database.exec` for several, as a migration does.
- **While `RESEND_API_KEY` is not set, mail is written to `outbox-mail/` in `DATA_DIR`** (`data/` by default). Open the newest file there to get a confirmation, reset or invitation link when running the server by hand.
- **To change a column's rules, a migration rebuilds the table: create `new_<table>`, copy the rows, drop the old table, rename the new one, and create its indexes again.** `migrate` turns foreign keys off around every migration, because with them on the drop deletes every row that cascades from the table. So a `DELETE` in a migration does not cascade: delete the dependent rows too, or `migrate` undoes the migration and names the tables left with broken references.
- **An error thrown by a port must not have a `status` property.** `app.ts` takes a 4xx there for the visitor's own mistake: it answers with that status and logs nothing. Put a provider's status in the message.
- **In a PowerShell script on Windows, run the Azure CLI as its own `python.exe`, as `scripts/set-key.ps1` does, not as `az`.** `az` is a `.cmd` file, and an AutoRun line in the registry can break those: "... was unexpected at this time". (2026-12-22)
- **`renderToStaticMarkup` runs no effects and never renders again. To test what a screen does, use `openScreen` in `client/src/testing/`.** It runs the screen in React itself on a small stand-in for the browser's document, and reaches the controls by their labels.
- **After an `eas` command edits `client/app.json`, read the diff.** `eas init` writes back values that a config plugin supplies, such as `extra.router`, and breaks the formatting.
