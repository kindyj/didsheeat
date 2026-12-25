# Backups of the database

Issue #11. How to set them up, check them and restore one is in [`hosting.md`](../hosting.md).

## Decided by Josh (2026-12-22)

- **The daily copies are kept in Azure Blob Storage,** in a storage account in the resource group `didsheeat`, in a private container. The app writes them there.
- **They are kept 30 days, then deleted.**

## How it works

- **The server takes the backup itself.** Every 15 minutes it lists the backups in the storage, and takes one if there is none of today, such as `2026-01-02.db` (UTC). So a restart forgets nothing. After one that failed it waits an hour before the next, because each copies the whole database.
- **What counts as a backup:** a file with such a name, big enough to be a database, saved at a time that has been. When today's name is taken by a file that does not count, the backup is saved as `2026-01-02-2.db`, because nothing in the storage is ever replaced.
- **The copy is made with SQLite's backup API, from the server's own connection,** 100 pages at a time on another thread. A copy from a second connection would either hold a lock that writes wait for, or start again at each write.
- **The copy is finished in a thread of its own.** There it is written again with `VACUUM`, so that it holds the rows there are and nothing else, and gets the check that a restore makes: whole, with exactly the tables that this server's migrations make, and no row that refers to nothing. A copy that fails is not sent.
- **Requests are answered meanwhile.** Measured on 2026-12-25 on a Windows PC with a rollback journal, a write about every 10 ms and no upload: no write failed. The longest write took 0.07 s during the backup of a 10 MB database (0.6 s in total), 0.8 s at 82 MB (3 s) and 1.8 s at 408 MB (22 s). Without a backup the longest took 0.5 to 0.6 s on the same disk. Not measured on the host.
- **A server that is told to stop breaks the backup off** and deletes its copy. What a server that was cut off left behind is deleted at the next start.
- **There is no key.** The web app's managed identity asks Azure for a token. Its role lets it list the backups and add one, and not read, change or delete one. A rule on the storage account deletes block blobs, which backups are, append blobs and their snapshots. Azure does so some time after day 30, not at a fixed hour.
- **So a restore starts with the owner,** who downloads the backup, with a role taken only for that.
- **There is no package for it.** Three HTTPS requests are needed (a token, a list and an upload), in `server/src/ports/azure-blob-storage.ts`.
- **`GET /api/health` says `is_backup_recent`,** and nothing else about backups, because anybody can read it. It is `true` only when the storage said at the last check that the newest backup is at most two days old. When the storage cannot be read, when backups are not set up, and until the first check has ended, it is `false`. It does not change `status`: a site without a backup is still up.
- **A restore works on files that no server has open.** It writes the restored database beside the old one, checks it there, moves the old file aside as it is and the new one in. So the old one may be damaged. Sessions and mailed links are emptied before that, so one that ended since the backup does not work again.
- **The site stays closed until the accounts are as they were before the restore,** so that nobody who was removed is back and no old password works. [`hosting.md`](../hosting.md#restoring-the-live-database) has the steps.
