#!/usr/bin/env bash
# Deploys the commit at the tip of main to https://didsheeat.com. Every deploy
# needs the owner's approval first. Read docs/hosting.md before running it.
#   bash scripts/deploy.sh             from Git Bash, at the repository's root
#   bash scripts/deploy.sh --dry-run   everything except the upload
set -euo pipefail
export MSYS_NO_PATHCONV=1 # keeps Git Bash from rewriting az arguments that start with /

GROUP=didsheeat
APP=didsheeat
PLAN_GROUP=Database
PLAN=asp-certdrill
MEMORY_LIMIT=85
SITE="https://didsheeat.com"
DIRECT="https://$APP.azurewebsites.net"
DEPLOYMENTS="https://$APP.scm.azurewebsites.net/api/deployments"
# How long to wait after the upload. The tests shorten these.
RECORD_WAIT_SECS="${DEPLOY_RECORD_WAIT_SECS:-600}"
SITE_WAIT_SECS="${DEPLOY_SITE_WAIT_SECS:-300}"

dry_run=false
case "${1:-}" in
  "") ;;
  --dry-run) dry_run=true ;;
  *)
    echo "Usage: bash scripts/deploy.sh [--dry-run]" >&2
    exit 2
    ;;
esac
cd "$(dirname "${BASH_SOURCE[0]}")/.."

# The temporary folder. A dry run that finishes keeps the zip in it.
work=""
keep_zip=false
explained=false
finish() {
  local code=$?
  if [ -n "$work" ] && $keep_zip; then
    find "$work" -mindepth 1 -maxdepth 1 ! -name app.zip -exec rm -rf {} +
  elif [ -n "$work" ]; then
    rm -rf "$work"
  fi
  if [ $code -ne 0 ] && ! $explained; then
    echo "DEPLOY FAILED: a command above stopped with an error." >&2
  fi
}
trap finish EXIT
# Turned into an ordinary exit, so that `finish` runs for a stopped deploy too.
trap 'exit 1' HUP INT TERM

step() { printf '\n== %s\n' "$*"; }

fail() {
  echo "DEPLOY FAILED: $*" >&2
  explained=true
  exit 1
}

# Stops a deploy. A dry run carries on, so one run shows every reason, and fails at the end.
refusals=0
refuse() {
  if ! $dry_run; then
    echo "REFUSED: $*" >&2
    explained=true
    exit 1
  fi
  echo "WOULD REFUSE: $*" >&2
  refusals=$((refusals + 1))
}

# az ends its lines with a carriage return on Windows.
azure() { az "$@" --only-show-errors --output tsv | tr -d '\r'; }

# One setting, compared here and never printed. Only for settings that are not secret.
setting() {
  azure webapp config appsettings list -g "$GROUP" -n "$APP" --query "[?name=='$1'].value | [0]"
}

status_of() { curl -s -o /dev/null --max-time 20 -w '%{http_code}' "$1" || true; }

newest_deployment() {
  azure rest --url "$DEPLOYMENTS" --resource "https://management.azure.com/" --query "$1"
}

# Sets `commit` the first time. After that the checkout must still be at it.
commit=""
check_code() {
  local branch changes head
  # Refs are named in full: a tag called main would otherwise be taken for the branch.
  branch="$(git symbolic-ref --quiet HEAD)" || branch="none"
  changes="$(git status --porcelain)"
  head="$(git rev-parse HEAD)"
  git fetch --quiet origin refs/heads/main || fail "could not read main on GitHub."
  commit="${commit:-$head}"
  [ "$branch" = refs/heads/main ] || refuse "not on main. Only reviewed, merged code is deployed."
  [ -z "$changes" ] || refuse "there are uncommitted changes."
  [ "$head" = "$commit" ] || refuse "the checkout moved from $commit to $head during the deploy."
  [ "$(git rev-parse FETCH_HEAD)" = "$commit" ] ||
    refuse "$commit is not the same commit as main on GitHub."
}

# Whether the exported files are still what the commit holds.
source_is_unchanged() {
  GIT_INDEX_FILE="$work/index" git read-tree "$commit" &&
    GIT_INDEX_FILE="$work/index" git --work-tree="$work/source" diff --quiet "$commit" --
}

# All of it is in a function so that bash has read the whole file before the first
# step: switching branch part way cannot change the script that is running.
main() {
  step "The code"
  check_code
  echo "Commit $commit"

  step "The shared plan's memory"
  plan_id="$(azure appservice plan show -g "$PLAN_GROUP" -n "$PLAN" --query id)"
  memory="$(azure monitor metrics list --resource "$plan_id" --metric MemoryPercentage \
    --interval PT5M --aggregation Average \
    --query "value[0].timeseries[0].data[?average!=null] | [-1].average")"
  if ! [[ "$memory" =~ ^[0-9]+(\.[0-9]+)?$ ]]; then
    refuse "could not read the memory use of $PLAN."
  elif awk -v used="$memory" -v limit="$MEMORY_LIMIT" 'BEGIN { exit !(used >= limit) }'; then
    refuse "$PLAN is using $memory% of its memory; the limit for a deploy is $MEMORY_LIMIT%."
  else
    echo "$PLAN: $memory% over five minutes (limit $MEMORY_LIMIT%)"
  fi

  step "The host's settings"
  [ "$(setting HOST)" = 0.0.0.0 ] ||
    refuse "HOST must be 0.0.0.0, or Azure cannot reach the server."
  # A deploy empties the app's own folder, so nothing it writes may be there.
  [ "$(setting DATA_DIR)" = /home/data ] || refuse "DATA_DIR must be /home/data."
  [ "$(setting DATABASE_PATH)" = /home/data/didsheeat.db ] ||
    refuse "DATABASE_PATH must be /home/data/didsheeat.db."
  [ "$(setting SCM_DO_BUILD_DURING_DEPLOYMENT)" = false ] ||
    refuse "SCM_DO_BUILD_DURING_DEPLOYMENT must be false. The zip is already built."
  startup="$(azure webapp config show -g "$GROUP" -n "$APP" --query appCommandLine)" ||
    fail "could not read the web app's startup command."
  [ -z "$startup" ] ||
    refuse "the web app has a startup command. The zip's package.json starts the server."
  [ "$(status_of "$DIRECT/")" = 403 ] || refuse "$DIRECT did not answer 403."
  echo "Checked"

  step "Checks, on a fresh copy of the commit"
  work="$(mktemp -d)"
  if command -v cygpath >/dev/null; then work="$(cygpath -m "$work")"; fi
  mkdir "$work/source" "$work/package"
  git archive --format=tar "$commit" | tar -x -C "$work/source"
  (
    cd "$work/source"
    npm ci --no-audit --no-fund
    npm test
    npm run typecheck
    npm run lint
    # A developer's own address may be set here, and Metro's cache may hold a build that used it.
    env -u EXPO_PUBLIC_API_URL npm run build:web --workspace client -- --clear
  )
  source_is_unchanged || fail "the checks or the build changed a committed file."

  step "Package"
  bash "$work/source/scripts/deploy-package.sh" "$commit" "$work/package"
  build_id="$(cat "$work/package/build-id")"
  [[ "$build_id" == "$commit"-* ]] || fail "the package is build $build_id, not commit $commit."

  step "The code again, just before the upload"
  check_code

  if $dry_run; then
    mv "$work/package/app.zip" "$work/app.zip"
    keep_zip=true
    step "Dry run finished: nothing was uploaded"
    echo "The zip is $work/app.zip"
    [ "$refusals" -eq 0 ] || fail "a real deploy would have been refused for $refusals reason(s), listed above"
    return
  fi

  step "Upload"
  before="$(newest_deployment '[0].id')"
  az webapp deploy -g "$GROUP" -n "$APP" --src-path "$work/package/app.zip" --type zip --clean true \
    --async true --track-status false --only-show-errors --output none

  step "Azure's record of the deploy"
  outcome=""
  deadline=$((SECONDS + RECORD_WAIT_SECS))
  while [ $SECONDS -lt $deadline ]; do
    # The deploy service restarts now and then, so one failed read is not an answer.
    latest="$(newest_deployment '[0].[id, to_string(status)]' | tr '\n' ' ')" || latest=""
    read -r id status _ <<<"$latest" || true
    if [ -n "${id:-}" ] && [ "$id" != "$before" ]; then
      echo "Deployment $id: status $status"
      case "$status" in
        4) outcome=ok ;;
        3) fail "Azure reports the deployment failed. Its log: $DEPLOYMENTS/$id/log" ;;
      esac
    fi
    if [ "$outcome" = ok ]; then break; fi
    sleep 10
  done
  [ "$outcome" = ok ] || fail "Azure did not report success within $RECORD_WAIT_SECS seconds: $DEPLOYMENTS"

  step "The site, through Cloudflare"
  live=""
  deadline=$((SECONDS + SITE_WAIT_SECS))
  while [ $SECONDS -lt $deadline ]; do
    page="$(curl -s --max-time 20 "$SITE/")" || page=""
    if [[ "$page" == *"$build_id"* ]]; then
      live=yes
      break
    fi
    sleep 10
  done
  [ -n "$live" ] || fail "$SITE is not running build $build_id after $SITE_WAIT_SECS seconds."
  health="$(curl -sS --fail --max-time 20 "$SITE/api/health")" || fail "$SITE/api/health did not answer."
  [[ "$health" == *'"status":"ok"'* ]] || fail "$SITE/api/health answered: $health"
  echo "$health"

  direct="$(status_of "$DIRECT/")"
  [ "$direct" = 403 ] || fail "the site is live, but $DIRECT answered $direct and must answer 403."

  step "Deployed $commit to $SITE"
}

main; exit
