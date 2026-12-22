# Did She Eat

A tracker for a baby's feedings, breast pumping, wet and dirty diapers, and weigh-ins. One codebase for the website at [didsheeat.com](https://didsheeat.com) and an iPhone app.

Under construction: the site only reports whether its server is working.

## Run it

You need Node 22.13 or later in the 22 line, and [gitleaks](https://github.com/gitleaks/gitleaks#installing) on your PATH to commit.

```sh
npm install
npm run build:web
npm start
```

Then open http://127.0.0.1:3000. No settings are needed; `.env.example` lists the ones there are.

To work on the screens with fast refresh on an iPhone or simulator, run `npm start --workspace client`. The app calls https://didsheeat.com unless `EXPO_PUBLIC_API_URL` says otherwise.

Before a change is done, these must be clean: `npm test`, `npm run typecheck`, `npm run lint` and `npm run build:web`. `npm run format` fixes what the formatter reports.

## Where things are

- How it is built and why: [`docs/decisions/0001-architecture.md`](docs/decisions/0001-architecture.md)
- Rules for working in this repository: [`CLAUDE.md`](CLAUDE.md)
- The words it uses: [`GLOSSARY.md`](GLOSSARY.md)
- Traps already hit: [`GOTCHAS.md`](GOTCHAS.md)
- The slice to copy: [`docs/examples/README.md`](docs/examples/README.md)
- Building the iPhone app and sending it to TestFlight: [`docs/iphone-build.md`](docs/iphone-build.md)

## License

AGPL-3.0. See [`LICENSE`](LICENSE).
