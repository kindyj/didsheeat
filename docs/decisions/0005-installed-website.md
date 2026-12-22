# The installed website

Issue #57. The website can be added to a phone's home screen or installed on a computer. It is the same website: nothing here is in the iPhone app.

## Decided by Josh (2026-12-22)

- **"if we're not already pwa compliant, that should be our next win."**
- **The first version is online-only** (`0003-client-screens.md`), so no entry is kept in the browser.

## What the browser keeps

- **Only the app shell of a build:** its page, scripts and pictures. The list is made with the build, and the service worker stores files at one moment only, when it is installed. Nothing that is asked for later is ever stored.
- **A request to `/api/`, or one with an `Authorization` header, never passes through the worker.** The outbox (#43) must keep to that.

## How a new build replaces the old one

- **The page comes from the server whenever it answers within 4 seconds,** so opening the app opens the newest build. Otherwise the kept page is shown, and the app says that the server cannot be reached.
- **Each build has a cache of its own, named after a hash of its files,** and a new build's worker takes over as soon as it has every file. If one is missing, or the page is of another build, it keeps nothing and the last build stays. The hash is not the id in `<meta name="build">`, which is written in at packaging and differs between two deploys of the same files.
- **The build before the newest is kept until the next one.** Expo loads a screen's script when the screen is first shown, and the server has only the newest build's, so an app that was open during a deploy would break without them.
- **An app that stays open asks for a new build each time it returns to the front,** and offers "Update" when there is one. It does not load itself again, because that would lose what is typed in a form.
- **The worker's address, `/app-shell-worker.js`, never changes.** The server sends it with `no-store`, so that Cloudflare does not keep it.
- **An unknown path whose last part has a dot answers 404,** not the page, so that a missing script or picture is never kept as one.

## How it is made

- The worker is `client/src/install/shell-worker.ts`. `npm run build:web` writes it into `client/dist` with the list of files, after Expo's export. There is no package for it.
- It is registered only by a production build of the website.
- Every icon is drawn from `client/assets/app-icon.svg` by `npm run icons --workspace client`, with Node alone. The drawing may hold only rectangles, and a test fails when an icon is not the drawing as it is now.
