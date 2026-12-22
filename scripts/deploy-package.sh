#!/usr/bin/env bash
# Builds the zip that Azure runs, then unpacks it and starts the server from it.
# scripts/deploy.sh calls this once `npm ci` and `npm run build:web` have run.
#   bash scripts/deploy-package.sh <empty folder>    writes <folder>/app.zip
# docs/hosting.md says what the zip holds and why.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

fail() {
  echo "PACKAGING FAILED: $*" >&2
  exit 1
}

[ $# -eq 1 ] && [ -d "$1" ] && [ -z "$(ls -A "$1")" ] || fail "give one existing, empty folder"
[ -f client/dist/index.html ] || fail "client/dist/index.html is missing: run npm run build:web"
command -v cygpath >/dev/null || fail "run this from Git Bash on Windows"

work="$(cygpath -m "$(cd "$1" && pwd)")"
app="$work/app"
commit="$(git rev-parse HEAD)"
# Windows' own tar writes zip files. Git Bash has no zip, and its tar cannot.
windows_tar="$(cygpath -u "$SYSTEMROOT")/System32/tar.exe"

server_pid=""
stop_server() {
  if [ -n "$server_pid" ]; then
    kill "$server_pid" 2>/dev/null || true
    wait "$server_pid" 2>/dev/null || true
    server_pid=""
  fi
}
trap stop_server EXIT

echo "Compiling the server"
npx --no-install tsc -p server/tsconfig.build.json --outDir "$app"

echo "Installing the server's packages at the versions in package-lock.json"
mkdir -p "$work/install/client" "$work/install/server" "$work/install/shared"
cp package.json package-lock.json "$work/install/"
for workspace in client server shared; do
  cp "$workspace/package.json" "$work/install/$workspace/"
done
(cd "$work/install" &&
  npm ci --omit=dev --ignore-scripts --no-audit --no-fund --workspace server --workspace shared)
# A package compiled for this PC would not load on the host, which is Linux.
native="$(find "$work/install/node_modules" -type f \( -name '*.node' -o -name '*.exe' -o -name '*.dll' \))"
[ -z "$native" ] || fail "a server package is built for one system only: $native"
# npm links a workspace into node_modules, and a zip cannot carry the link.
rm -rf "$work/install/node_modules/@didsheeat"
mv "$work/install/node_modules" "$app/node_modules"
mkdir -p "$app/node_modules/@didsheeat"
mv "$app/shared" "$app/node_modules/@didsheeat/shared"
cat >"$app/node_modules/@didsheeat/shared/package.json" <<'JSON'
{ "name": "@didsheeat/shared", "type": "module", "exports": "./src/index.js" }
JSON

# With no startup command set, App Service runs this start script.
cat >"$app/package.json" <<'JSON'
{ "name": "didsheeat", "private": true, "type": "module", "scripts": { "start": "node server/src/index.js" } }
JSON

mkdir -p "$app/client"
cp -R client/dist "$app/client/dist"
# The server reads this page once, as it starts, so the commit the site shows is
# the commit that is running.
marker="<meta name=\"commit\" content=\"$commit\">"
sed -i "s|</head>|$marker</head>|" "$app/client/dist/index.html"
grep -qF "$marker" "$app/client/dist/index.html" || fail "could not write the commit into index.html"

echo "Writing the zip"
(cd "$app" && "$windows_tar" -a -c -f "$work/app.zip" client node_modules package.json server)

echo "Unpacking the zip and starting the server from it"
mkdir "$work/unpacked"
"$windows_tar" -x -f "$work/app.zip" -C "$work/unpacked"
log="$work/server.log"
(cd "$work/unpacked" && HOST=127.0.0.1 PORT=0 DATABASE_PATH="$work/check.db" \
  exec node server/src/index.js >"$log" 2>&1) &
server_pid=$!
port=""
for _ in $(seq 30); do
  port="$(sed -n 's/.*port: \([0-9][0-9]*\).*/\1/p' "$log")"
  if [ -n "$port" ] || ! kill -0 "$server_pid" 2>/dev/null; then break; fi
  sleep 1
done
if [ -z "$port" ]; then
  cat "$log" >&2
  fail "the unpacked server did not start"
fi
health="$(curl -sS --fail --max-time 10 "http://127.0.0.1:$port/api/health")" ||
  fail "the unpacked server did not answer /api/health"
[[ "$health" == *'"status":"ok"'* ]] || fail "unexpected health reply: $health"
page="$(curl -sS --fail --max-time 10 "http://127.0.0.1:$port/")" ||
  fail "the unpacked server did not send the page"
[[ "$page" == *"$marker"* ]] || fail "the unpacked server did not send this commit's page"
stop_server

echo "Packaged $commit: $(du -h "$work/app.zip" | cut -f1), started from the zip and answered $health"
