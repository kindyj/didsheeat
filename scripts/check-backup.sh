#!/usr/bin/env bash
# Says whether the live database has a recent backup. Read only; needs no sign-in.
#   bash scripts/check-backup.sh
# Prints BACKUP IS RECENT and exits 0 only when the site itself says that a backup
# succeeded within two days. Anything else, no answer included, prints NO RECENT
# BACKUP and exits 1.
set -euo pipefail
site=https://didsheeat.com

# -q leaves out this user's own curl settings, which could follow a redirect.
answer="$(curl -q -sS --max-time 20 -w '\n%{http_code}' "$site/api/health")" || answer=""
# The last field is there only while the origin check reports (docs/hosting.md).
reporting='(,"requests_origin_check_would_refuse":[0-9]+)?'
expected='^\{"status":"ok","checked_at":"[^"]+","is_backup_recent":true'"$reporting"'\}'$'\n''200$'
if [[ "$answer" =~ $expected ]]; then
  echo "BACKUP IS RECENT: $site has had a backup within two days."
else
  echo "NO RECENT BACKUP: $site does not say that it has had a backup within two days." >&2
  exit 1
fi
