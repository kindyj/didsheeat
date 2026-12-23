# The installed website

Issue #57. The website can be added to a phone's home screen or installed on a computer. It is the same website: nothing here is in the iPhone app.

## Decided by Josh (2026-12-22)

- **"if we're not already pwa compliant, that should be our next win."**
- **The first version is online-only** (`0003-client-screens.md`), so no entry is kept in the browser.

## What the browser keeps

- **Only the app shell of a build:** its page, scripts and pictures. The list is made with the build, and the service worker stores files at one moment only, when it is installed. Nothing that is asked for later is ever stored.
- **A request to `/api/`, or one with an `Authorization` header, never passes through the worker.** The outbox (#43) must keep to that.
- **The worker does not answer the address Google returns to,** `/google-sign-in`. That page always comes from the server.

## How a new build replaces the old one

- **The page comes from the server whenever it answers within 4 seconds,** so opening the app opens the newest build. Otherwise the kept page is shown, and the app says that the server cannot be reached.
- **Each build has a cache of its own, named after the time it was made,** and a new build's worker takes over as soon as it has every file. If one is missing, or the page is of another build, it keeps nothing and the last build stays. `npm run build:web` writes the time into the worker and into the page's `<meta name="built-at-ms">`. The id in `<meta name="build">` is for `scripts/deploy.sh`, which adds it later, at packaging.
- **The build before the newest is kept until the next one.** Expo loads a screen's script when the screen is first shown, and the server has only the newest build's, so an app that was open during a deploy would break without them. An app left open across two deploys has lost them, and needs to be loaded again.
- **An app that stays open asks for a new build each time it returns to the front,** and offers "Update" when the worker's build is newer than the page's own and its scripts differ. The time decides, because right after a deploy the page is already the new build while the last build's worker is still there. The app does not load itself again, because that would lose what is typed in a form.
- **The worker's address, `/app-shell-worker.js`, never changes.** The server sends it with `no-store`, so that Cloudflare does not keep it.
- **That address must always serve a worker.** A browser keeps the worker it has when the address answers 404 or anything but a script, so deploying a build without one removes nothing.
- **To withdraw a bad worker, serve at that address one that removes itself:** on `install` it calls `skipWaiting()`, and on `activate` it deletes every cache whose name starts with `app-shell-` and calls `registration.unregister()`. Each browser drops the old one the next time it opens the site, and the website goes on without a worker.
- **A changed icon reaches browsers late.** Icons have no hash in their names. Cloudflare and browsers may keep one for 4 hours (seen on `/favicon.ico`, 2026-12-22), and a worker installed in that time keeps the old one until the next build. When an app that is already installed changes its icon is up to the system. To have a new icon used at once, give its file a new name in `client/src/install/icons.ts`, `client/public/manifest.webmanifest` and `client/public/index.html`.
- **An unknown path whose last part has a dot answers 404,** not the page, so that a missing script or picture is never kept as one.

## How it is made

- The worker is `client/src/install/shell-worker.ts`. `npm run build:web` writes it into `client/dist` with the list of files, after Expo's export. There is no package for it.
- It is registered only by a production build of the website.
- Every icon is drawn from `client/assets/app-icon.svg` by `npm run icons --workspace client`, with Node alone. The drawing may hold only rectangles, and a test fails when an icon is not the drawing as it is now.
