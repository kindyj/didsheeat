# Backups of the database

Issue #11. How to set them up, check them and restore one is in [`hosting.md`](../hosting.md).

## Decided by Josh (2026-12-22)

- **The daily copies are kept in Azure Blob Storage,** in a storage account in the resource group `didsheeat`, in a private container. The app writes them there.
- **They are kept 30 days, then deleted.**

## How it works

- **The server takes the backup itself.** Every 15 minutes it asks the storage whether there is a backup named after today, such as `2026-01-02.db` (UTC), and takes one if not. So a restart forgets nothing, and a failed backup is tried again within 15 minutes.
- **The copy is made with SQLite's backup API,** while the server goes on answering. It is then written again with `VACUUM`, so that it holds the rows there are and nothing else, and checked with `PRAGMA integrity_check`. A copy that fails is not sent.
- **There is no key.** The web app's managed identity asks Azure for a token. Its role lets it read a backup and add one, not change or delete one, so a fault in the app cannot damage the backups there are. Azure deletes the old ones by a rule on the storage account.
- **There is no package for it.** Four HTTPS requests are needed (a token, and `HEAD`, `PUT` and `GET` of a blob), in `server/src/ports/azure-blob-storage.ts`.
- **`GET /api/health` says `is_backup_recent`,** and nothing else about backups, because anybody can read it. It is `true` only when the storage said at the last check that the newest backup is at most two days old. When the storage cannot be read, when backups are not set up, and until the first check has ended, it is `false`. It does not change `status`: a site without a backup is still up.
- **A restore writes into the database through SQLite's backup API too,** under SQLite's locks, so the server can be running. It checks the backup first, and keeps what it replaces beside it.
