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
# Any command that fails without a message of its own.
trap 'echo "DEPLOY FAILED at line $LINENO of scripts/deploy.sh" >&2' ERR

step() { printf '\n== %s\n' "$*"; }

fail() {
  echo "DEPLOY FAILED: $*" >&2
  exit 1
}

# Stops a deploy. A dry run carries on, so one run shows every reason, and fails at the end.
refusals=0
refuse() {
  if ! $dry_run; then
    echo "REFUSED: $*" >&2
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

step "The code"
[ "$(git rev-parse --abbrev-ref HEAD)" = main ] ||
  refuse "not on main. Only reviewed, merged code is deployed."
[ -z "$(git status --porcelain)" ] || refuse "there are uncommitted changes."
git fetch --quiet origin main
[ "$(git rev-parse HEAD)" = "$(git rev-parse FETCH_HEAD)" ] ||
  refuse "HEAD is not the same commit as main on GitHub."
commit="$(git rev-parse HEAD)"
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
[[ "$(setting DATABASE_PATH)" == /home/data/* ]] ||
  refuse "DATABASE_PATH must be under /home/data. A deploy empties the app's own folder."
[ "$(setting SCM_DO_BUILD_DURING_DEPLOYMENT)" = false ] ||
  refuse "SCM_DO_BUILD_DURING_DEPLOYMENT must be false. The zip is already built."
[ -z "$(azure webapp config show -g "$GROUP" -n "$APP" --query appCommandLine)" ] ||
  refuse "the web app has a startup command. The zip's package.json starts the server."
[ "$(status_of "$DIRECT/")" = 403 ] || refuse "$DIRECT did not answer 403."
echo "Checked"

step "Checks"
npm ci --no-audit --no-fund
npm test
npm run typecheck
npm run lint
# Built without client/.env, which may point the site at a developer's own server,
# and without Metro's cache, which may hold a build that did.
env -u EXPO_PUBLIC_API_URL EXPO_NO_DOTENV=1 npm run build:web --workspace client -- --clear

step "Package"
work="$(cygpath -m "$(mktemp -d)")"
bash scripts/deploy-package.sh "$work"
[ -z "$(git status --porcelain)" ] || refuse "the checks or the build changed a committed file."

if $dry_run; then
  step "Dry run finished: nothing was uploaded"
  echo "The zip is $work/app.zip"
  [ "$refusals" -eq 0 ] || fail "a real deploy would have been refused for $refusals reason(s), listed above"
  exit 0
fi

step "Upload"
before="$(newest_deployment '[0].id')"
az webapp deploy -g "$GROUP" -n "$APP" --src-path "$work/app.zip" --type zip --clean true \
  --async true --track-status false --only-show-errors --output none

step "Azure's record of the deploy"
outcome=""
deadline=$((SECONDS + 600))
while [ $SECONDS -lt $deadline ]; do
  # The deploy service restarts now and then, so one failed read is not an answer.
  latest="$(newest_deployment '[0].[id, to_string(status)]' | tr '\n' ' ')" || latest=""
  read -r id status _ <<<"$latest" || true
  if [ -n "${id:-}" ] && [ "$id" != "$before" ]; then
    echo "Deployment $id: status $status"
    case "$status" in
      4) outcome=ok && break ;;
      3) fail "Azure reports the deployment failed. Its log: $DEPLOYMENTS/$id/log" ;;
    esac
  fi
  sleep 10
done
[ "$outcome" = ok ] || fail "Azure did not report success within 10 minutes: $DEPLOYMENTS"

step "The site, through Cloudflare"
live=""
deadline=$((SECONDS + 300))
while [ $SECONDS -lt $deadline ]; do
  page="$(curl -s --max-time 20 "$SITE/")" || page=""
  if [[ "$page" == *"$commit"* ]]; then
    live=yes
    break
  fi
  sleep 10
done
[ -n "$live" ] || fail "$SITE is not running $commit after 5 minutes."
health="$(curl -sS --fail --max-time 20 "$SITE/api/health")" || fail "$SITE/api/health did not answer."
[[ "$health" == *'"status":"ok"'* ]] || fail "$SITE/api/health answered: $health"
echo "$health"

direct="$(status_of "$DIRECT/")"
[ "$direct" = 403 ] || fail "the site is live, but $DIRECT answered $direct and must answer 403."
rm -rf "$work"

step "Deployed $commit to $SITE"
