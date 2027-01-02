# Did She Eat

A tracker for a baby's feedings, breast pumping, wet and dirty diapers, and weigh-ins. One codebase for the website at [didsheeat.com](https://didsheeat.com) and an iPhone app.

Anyone can sign up on the website to log feedings, pumping, diapers and weigh-ins, and invite other caregivers to share them. The iPhone app is not in the App Store yet.

## Run it

You need Node 26, or 22.18 or later in the 22 line, and [gitleaks](https://github.com/gitleaks/gitleaks#installing) on your PATH to commit.

```sh
npm ci
npm run hooks
npm run build:web
npm start
```

`.npmrc` keeps packages from running scripts as they are installed, so `npm run hooks` is what sets up the git hook (`npm test` runs it too). It also keeps npm from choosing a version published in the last seven days when a package is added or upgraded; `npm ci` installs what the lockfile says. Only npm 11, the one with Node 26, does this: add or upgrade packages with that.

Then open http://127.0.0.1:3000. No settings are needed; see [Settings](#settings) for the ones there are.

To work on the screens with fast refresh on an iPhone or simulator, run `npm start --workspace client`. The app calls https://didsheeat.com unless `EXPO_PUBLIC_API_URL` says otherwise.

Before a change is done, these must be clean: `npm test`, `npm run typecheck`, `npm run lint` and `npm run build:web`. `npm run format` fixes what the formatter reports. After a change to the website, `npm run test:browser` must be clean too: it uses the built website in Google Chrome, which has to be installed.

## Settings

The server reads its settings from the environment, and `npm start` also from `.env`. `server/src/settings.ts` defines them all. These two are for mail:

| Setting          | Default                                     | What it is for                                                                                                                                     |
| ---------------- | ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `RESEND_API_KEY` | none                                        | Secret. With it, mail is sent through [Resend](https://resend.com). Without it, each message is written to a file in `outbox-mail/` in `DATA_DIR`. |
| `MAIL_FROM`      | `Did She Eat <no-reply@mail.didsheeat.com>` | Who mail is from: an address, alone or as `Name <address>`. Its domain must be verified at Resend.                                                 |

The owner puts the key on the host with PowerShell 7 and the Azure CLI, signed in:

```sh
pwsh -NoProfile -File scripts/set-key.ps1 Resend
```

It asks for the key at a hidden prompt. Never set a key with a bare `az webapp config appsettings set`: the value lands in the shell's history. Saving the key restarts the app, so do not run it during a deploy or deploy in the 5 minutes after it.

## Where things are

- How it is built and why: [`docs/decisions/0001-architecture.md`](docs/decisions/0001-architecture.md)
- Rules for working in this repository: [`CLAUDE.md`](CLAUDE.md)
- The words it uses: [`GLOSSARY.md`](GLOSSARY.md)
- Traps already hit: [`GOTCHAS.md`](GOTCHAS.md)
- Where it runs and how it is deployed: [`docs/hosting.md`](docs/hosting.md)
- The slice to copy: [`docs/examples/README.md`](docs/examples/README.md)
- Building the iPhone app and sending it to TestFlight: [`docs/iphone-build.md`](docs/iphone-build.md)

## License

AGPL-3.0. See [`LICENSE`](LICENSE).

The growth tables in `server/src/weigh-ins/weight-for-age/` are copyright the World Health Organization and licensed under GPL-3: see [`LICENSE`](server/src/weigh-ins/weight-for-age/LICENSE) beside them.

The Google logo in `client/public/google-g.png` belongs to Google and is not covered by that licence. Google's terms for using it: https://developers.google.com/identity/branding-guidelines

## Contributions and issues

Pull requests from outside are not taken. To report a bug, open an [issue](https://github.com/kindyj/didsheeat/issues) in this repository. Issues are public, so leave out anything personal about you or a baby.

## Reporting a security problem

Report it privately, by email to contact@didsheeat.com. Please do not open a public issue for it.
