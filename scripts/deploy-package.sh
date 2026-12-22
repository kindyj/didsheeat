#!/usr/bin/env bash
# Builds the zip that Azure runs, then unpacks it and starts the server from it.
#   bash scripts/deploy-package.sh <commit> <empty folder>
# writes app.zip and build-id in the folder. It packages the tree this file is in,
# after `npm ci` and `npm run build:web`. The caller vouches that the tree is
# <commit>: scripts/deploy.sh exports it afresh. docs/hosting.md says what the zip
# holds and why.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

fail() {
  echo "PACKAGING FAILED: $*" >&2
  exit 1
}

[ $# -eq 2 ] || fail "give a commit and an empty folder"
commit="$1"
[[ "$commit" =~ ^[0-9a-f]{40}$ ]] || fail "not a full commit id: $commit"
[ -d "$2" ] && [ -z "$(ls -A "$2")" ] || fail "not an existing, empty folder: $2"
[ -f client/dist/index.html ] || fail "client/dist/index.html is missing: run npm run build:web"

work="$(cd "$2" && pwd)"
if command -v cygpath >/dev/null; then
  # Windows' own tar writes zip files. Git Bash has no zip, and its tar cannot.
  work="$(cygpath -m "$work")"
  windows_tar="$(cygpath -u "$SYSTEMROOT")/System32/tar.exe"
  zip_folder() { "$windows_tar" -a -c -f "$1" ./*; }
  unzip_into() { "$windows_tar" -x -f "$1" -C "$2"; }
else
  zip_folder() { zip -q -r "$1" ./*; }
  unzip_into() { unzip -q "$1" -d "$2"; }
fi
app="$work/app"
# Different for every package, so a second deploy of one commit can be told from the first.
build_id="$commit-$(date -u +%Y%m%dT%H%M%SZ)"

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
install="$work/install"
mkdir -p "$install/client" "$install/server" "$install/shared"
cp package.json package-lock.json "$install/"
for workspace in client server shared; do
  cp "$workspace/package.json" "$install/$workspace/"
done
(cd "$install" &&
  npm ci --omit=dev --ignore-scripts --no-audit --no-fund --workspace server --workspace shared)
# npm puts a package here when two workspaces need different versions of it. Only the
# root node_modules goes into the zip, so the server would run on the wrong version.
for workspace in server shared; do
  nested="$install/$workspace/node_modules"
  if [ -d "$nested" ] && [ -n "$(ls -A "$nested")" ]; then
    fail "npm put packages in $workspace/node_modules, which the zip leaves out: $(ls -A "$nested")"
  fi
done
# A package compiled for one system may not load on the host.
native="$(find "$install/node_modules" -type f \
  \( -name '*.node' -o -name '*.exe' -o -name '*.dll' -o -name '*.so' \))"
[ -z "$native" ] || fail "a server package is built for one system only: $native"
# npm links a workspace into node_modules, and a zip cannot carry the link.
rm -rf "$install/node_modules/@didsheeat"
mv "$install/node_modules" "$app/node_modules"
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
# The server reads this page once, as it starts, so the build the site shows is the
# build that is running.
marker="<meta name=\"build\" content=\"$build_id\">"
page_file="$app/client/dist/index.html"
sed "s|</head>|$marker</head>|" client/dist/index.html >"$page_file"
grep -qF "$marker" "$page_file" || fail "could not write the build id into index.html"

echo "Writing the zip"
(cd "$app" && zip_folder "$work/app.zip")

echo "Unpacking the zip and starting the server from it"
mkdir "$work/unpacked"
unzip_into "$work/app.zip" "$work/unpacked"
log="$work/server.log"
(cd "$work/unpacked" &&
  HOST=127.0.0.1 PORT=0 DATA_DIR="$work/check" DATABASE_PATH="$work/check/didsheeat.db" \
    exec node server/src/index.js >"$log" 2>&1) &
server_pid=$!
port=""
for _ in $(seq 30); do
  if [ -f "$log" ]; then port="$(sed -n 's/.*port: \([0-9][0-9]*\).*/\1/p' "$log")"; fi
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
[[ "$page" == *"$marker"* ]] || fail "the unpacked server did not send this build's page"
stop_server

printf '%s\n' "$build_id" >"$work/build-id"
echo "Packaged $build_id: $(du -h "$work/app.zip" | cut -f1), started from the zip and answered $health"
