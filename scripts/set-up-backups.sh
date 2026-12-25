#!/usr/bin/env bash
# Creates the place where the server keeps its backups, and then tells the server
# about it. It changes Azure and restarts the site, so it needs the owner's approval
# first. Read "Backups" in docs/hosting.md before running it.
#   bash scripts/set-up-backups.sh --dry-run   shows what it would create, changes nothing
#   bash scripts/set-up-backups.sh             from Git Bash, signed in to az
# It stops at the first error. Running it again carries on from there.
set -euo pipefail
export MSYS_NO_PATHCONV=1 # keeps Git Bash from rewriting az arguments that start with /

GROUP=didsheeat
APP=didsheeat
cd "$(dirname "${BASH_SOURCE[0]}")/.."

dry_run=false
case "$*" in
  "") ;;
  --dry-run) dry_run=true ;;
  *)
    echo "Usage: bash scripts/set-up-backups.sh [--dry-run]" >&2
    exit 2
    ;;
esac

explained=false
finish() {
  local code=$?
  if [ $code -ne 0 ] && ! $explained; then
    echo "NOT SET UP: a command above stopped with an error." >&2
  fi
}
trap finish EXIT

fail() {
  echo "NOT SET UP: $*" >&2
  explained=true
  exit 1
}

# az ends its lines with a carriage return on Windows.
subscription="$(az account show --query id --output tsv | tr -d '\r')"
azure() { az "$@" --subscription "$subscription" --only-show-errors --output tsv | tr -d '\r'; }

deploy_template() {
  local action="$1" principal_id="$2"
  shift 2
  azure deployment group "$action" -g "$GROUP" --template-file azure/backup-storage.json \
    --parameters webAppPrincipalId="$principal_id" "$@"
}

host="$(azure webapp show -g "$GROUP" -n "$APP" --query defaultHostName)"
[ "$host" = "$APP.azurewebsites.net" ] || fail "this subscription does not have the web app $APP."

if $dry_run; then
  principal_id="$(azure webapp show -g "$GROUP" -n "$APP" --query identity.principalId)"
  if [ -z "$principal_id" ] || [ "$principal_id" = None ]; then
    echo "The web app has no identity yet. It would get one, shown here as zeros."
    principal_id=00000000-0000-0000-0000-000000000000
  fi
  deploy_template what-if "$principal_id"
  echo "DRY RUN: nothing was changed."
  exit 0
fi

echo "Giving the web app an identity."
principal_id="$(azure webapp identity assign -g "$GROUP" -n "$APP" --query principalId)"
[[ "$principal_id" =~ ^[0-9a-f-]{36}$ ]] || fail "the web app's identity could not be read."

echo "Creating the storage, its 30-day rule and the web app's role."
container_url="$(deploy_template create "$principal_id" --query properties.outputs.containerUrl.value)"
[[ "$container_url" =~ ^https://([a-z0-9]{3,24})\.blob\.core\.windows\.net/database$ ]] ||
  fail "the address of the container could not be read."
account="${BASH_REMATCH[1]}"

# The names of storage accounts are shared by everybody on Azure, so the server is only
# pointed at one that is certainly in this resource group.
owned="$(azure storage account list -g "$GROUP" --query "[?name=='$account'].name | [0]")"
[ "$owned" = "$account" ] || fail "the storage account $account is not in the resource group $GROUP."

echo "Telling the server where to keep backups. This restarts it."
azure webapp config appsettings set -g "$GROUP" -n "$APP" \
  --settings BACKUP_CONTAINER_URL="$container_url" --query "length(@)" >/dev/null

echo "SET UP: backups go to $container_url."
