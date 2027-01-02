#!/usr/bin/env bash
# Deploys the commit at the tip of main on GitHub to https://didsheeat.com. Every
# deploy needs the owner's approval first. Read docs/hosting.md before running it.
#   bash scripts/deploy.sh                      from Git Bash
#   bash scripts/deploy.sh --dry-run            everything except the upload
#   bash scripts/deploy.sh --dry-run <branch>   the same, for another branch on GitHub
set -euo pipefail
export MSYS_NO_PATHCONV=1 # keeps Git Bash from rewriting az arguments that start with /

# The code comes from this address and nowhere else. Git runs without the settings of
# this shell, this user or this PC, and with every object as GitHub sent it.
REPOSITORY="https://github.com/kindyj/didsheeat.git"
for name in $(compgen -e); do
  case "$name" in GIT_*) unset "$name" ;; esac
done
export GIT_CONFIG_NOSYSTEM=1 GIT_NO_REPLACE_OBJECTS=1 GIT_TERMINAL_PROMPT=0

GROUP=didsheeat
APP=didsheeat
MEMORY_LIMIT=85
DOMAIN=didsheeat.com
SITE="https://$DOMAIN"
DIRECT_HOST="$APP.azurewebsites.net"
DIRECT="https://$DIRECT_HOST"
DEPLOYMENTS="https://$APP.scm.azurewebsites.net/api/deployments"
# How long to wait after the upload. The tests shorten these.
RECORD_WAIT_SECS="${DEPLOY_RECORD_WAIT_SECS:-600}"
SITE_WAIT_SECS="${DEPLOY_SITE_WAIT_SECS:-300}"

usage() {
  echo "Usage: bash scripts/deploy.sh [--dry-run [branch]]" >&2
  exit 2
}
dry_run=false
branch=main
case "${1:-}" in
  "") ;;
  --dry-run)
    [ $# -le 2 ] || usage
    dry_run=true
    branch="${2:-main}"
    ;;
  *) usage ;;
esac
this_script="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$(basename "${BASH_SOURCE[0]}")"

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
subscription=""
azure() {
  az "$@" --subscription "$subscription" --only-show-errors --output tsv | tr -d '\r'
}

webapp() { azure webapp show -g "$GROUP" -n "$APP" --query "$1"; }

# Counts the settings that match, so a value never leaves Azure's answer.
settings_matching() {
  azure webapp config appsettings list -g "$GROUP" -n "$APP" --query "length([?$1])"
}

# One setting, compared here and never printed. Only for settings that are not secret.
setting() {
  azure webapp config appsettings list -g "$GROUP" -n "$APP" --query "[?name=='$1'].value | [0]"
}

status_of() { curl -s -o /dev/null --max-time 20 -w '%{http_code}' "$1" || true; }

newest_deployment() {
  azure rest --url "$DEPLOYMENTS" --resource "https://management.azure.com/" --query "$1"
}

# The git repository and the files of the commit, both inside the temporary folder.
fresh() {
  git --git-dir="$work/repository" --work-tree="$work/source" \
    -c core.attributesFile="$work/empty" -c core.excludesFile="$work/empty" "$@"
}

# Prints the commit the branch is at on GitHub now. The ref is named in full, so
# nothing else called main can be taken for the branch.
commit_on_github() {
  fresh fetch --quiet --depth=1 "$REPOSITORY" "refs/heads/$branch" || return 1
  fresh rev-parse --verify --quiet 'FETCH_HEAD^{commit}'
}

# Whether the files are still exactly what the commit holds, ignored files aside.
source_is_unchanged() {
  local changes
  changes="$(fresh status --porcelain)" || return 1
  [ -z "$changes" ]
}

# All of it is in a function so that bash has read the whole file before the first
# step: a change to this file part way cannot change the script that is running.
main() {
  work="$(mktemp -d)"
  if command -v cygpath >/dev/null; then work="$(cygpath -m "$work")"; fi
  mkdir "$work/source" "$work/package"
  : >"$work/empty"
  export GIT_CONFIG_GLOBAL="$work/empty"

  step "The code, from GitHub"
  git init --quiet --bare --template= "$work/repository"
  commit="$(commit_on_github)" || fail "could not read $branch from $REPOSITORY."
  fresh checkout --quiet --detach "$commit"
  fresh log -1 --format='Commit %H%n%cd  %s' --date=iso-local "$commit"
  [ "$branch" = main ] || refuse "$branch is not main. Only reviewed, merged code is deployed."
  cmp -s "$this_script" "$work/source/scripts/deploy.sh" ||
    refuse "this copy of scripts/deploy.sh is not the one in that commit. Update the checkout."

  step "The Azure account"
  subscription="$(az account show --query id --only-show-errors --output tsv | tr -d '\r')"
  [ -n "$subscription" ] || fail "az is not signed in."
  identity="$(webapp "join(' ', [defaultHostName, to_string(contains(hostNames, '$DOMAIN'))])")"
  [ "$identity" = "$DIRECT_HOST true" ] ||
    refuse "the web app $APP in this subscription is not the one that serves $DOMAIN."
  echo "Checked"

  step "The shared plan's memory"
  plan_id="$(webapp appServicePlanId)"
  plan="${plan_id##*/}"
  memory="$(azure monitor metrics list --resource "$plan_id" --metric MemoryPercentage \
    --interval PT5M --aggregation Average \
    --query "value[0].timeseries[0].data[?average!=null] | [-1].average")"
  if ! [[ "$memory" =~ ^[0-9]+(\.[0-9]+)?$ ]]; then
    refuse "could not read the memory use of $plan."
  elif awk -v used="$memory" -v limit="$MEMORY_LIMIT" 'BEGIN { exit !(used >= limit) }'; then
    refuse "$plan is using $memory% of its memory; the limit for a deploy is $MEMORY_LIMIT%."
  else
    echo "$plan: $memory% over five minutes (limit $MEMORY_LIMIT%)"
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
  [ "$(setting PUBLIC_URL)" = "$SITE" ] || refuse "PUBLIC_URL must be $SITE."
  [ "$(settings_matching "name=='VISITOR_HEADER' && value!=''")" = 1 ] ||
    refuse "VISITOR_HEADER must be set."
  startup="$(azure webapp config show -g "$GROUP" -n "$APP" --query appCommandLine)" ||
    fail "could not read the web app's startup command."
  # The one command allowed is the zip's start script, run without npm.
  allowed_startup="node server/src/index.js"
  [ -z "$startup" ] || [ "$startup" = "$allowed_startup" ] ||
    refuse "the web app has a startup command other than \"$allowed_startup\", the only one allowed."
  [ "$(status_of "$DIRECT/")" = 403 ] || refuse "$DIRECT did not answer 403."
  echo "Checked"

  step "Checks, on the files of that commit"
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

  step "GitHub again, just before the upload"
  [ "$(commit_on_github)" = "$commit" ] ||
    refuse "$branch on GitHub is no longer at $commit, or could not be read."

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
  az webapp deploy --subscription "$subscription" -g "$GROUP" -n "$APP" \
    --src-path "$work/package/app.zip" --type zip --clean true \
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
