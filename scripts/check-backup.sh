#!/usr/bin/env bash
# Says whether the live database has a recent backup. Read only; needs no sign-in.
#   bash scripts/check-backup.sh
# Prints BACKUP IS RECENT and exits 0 only when the site itself says that a backup
# succeeded within two days. Anything else, no answer included, prints NO RECENT
# BACKUP and exits 1.
set -euo pipefail
site=https://didsheeat.com

health="$(curl -sS --fail --max-time 20 "$site/api/health")" || health=""
if [[ "$health" == *'"is_backup_recent":true'* ]]; then
  echo "BACKUP IS RECENT: $site has had a backup within two days."
else
  echo "NO RECENT BACKUP: $site does not say that it has had a backup within two days." >&2
  exit 1
fi
