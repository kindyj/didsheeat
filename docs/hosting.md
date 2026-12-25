# Hosting

The site runs on Azure App Service behind Cloudflare. Set up on 2026-12-22.

**Every deploy, and every change to Azure or DNS, needs the owner's approval first** (see `CLAUDE.md`).

## The app and Cloudflare

- Web app **`didsheeat`** in resource group **`didsheeat`** (Central US), Linux, Node 22. It runs on the plan `asp-certdrill` in resource group `Database`, shared with the owner's other apps by the owner's decision, so it shares that plan's CPU and memory. HTTPS only, minimum TLS 1.2, HTTP/2, always on, FTPS disabled.
- **https://didsheeat.com** reaches the app through Cloudflare's proxy. Visitors get Cloudflare's certificate.

| Record  | Name                     | Points to                                                                       | Proxied |
| ------- | ------------------------ | ------------------------------------------------------------------------------- | ------- |
| TXT     | `asuid`                  | the app's domain verification id, which proves ownership to Azure               | no      |
| CNAME   | `didsheeat.com`          | `didsheeat.azurewebsites.net`                                                   | yes     |
| CNAME   | `www`                    | `didsheeat.com`; a redirect rule answers `https://www.*` with a 301 to the root | yes     |
| TXT     | `resend._domainkey.mail` | DKIM for the sending domain `mail.didsheeat.com` at Resend                      | no      |
| MX, TXT | `send.mail`              | Resend's bounce address and SPF                                                 | no      |
| CNAME   | `rsend.mail`             | Resend                                                                          | no      |

- **Every answer under `/api` carries `Cache-Control: no-store`,** set in one place in `server/src/app.ts`. Of the website's own files only the service worker gets it (`server/src/web-export.ts`).
- **Never give Cloudflare a rule that caches `/api`.**
- **Only Cloudflare can reach the app.** The access restrictions in `azure/origin-access.json` allow Cloudflare's published ranges and deny everything else. Test the live site through https://didsheeat.com.
- **After any change to the app's networking**, this must print 403: `curl -s -o /dev/null -w "%{http_code}" https://didsheeat.azurewebsites.net/`
- The ranges match cloudflare.com/ips as of 2026-12-22. When Cloudflare changes its list, change the file, then apply it from Git Bash at the repository's root:

```sh
export MSYS_NO_PATHCONV=1
az rest --method patch --output none \
  --url "https://management.azure.com/subscriptions/$(az account show --query id -o tsv | tr -d '\r')/resourceGroups/didsheeat/providers/Microsoft.Web/sites/didsheeat/config/web?api-version=2023-12-01" \
  --body @azure/origin-access.json
```

## Settings

Configuration lives in the app's settings on Azure, not in the repository. `server/src/settings.ts` defines what the server reads; a setting it does not read yet does no harm.

`scripts/deploy.sh` refuses to run while one of these is wrong:

| Setting                          | Value                     | Why                                                                                                                                 |
| -------------------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `HOST`                           | `0.0.0.0`                 | The default accepts connections only from inside the container.                                                                     |
| `DATA_DIR`                       | `/home/data`              | The folder for everything the server writes. A deploy empties the app's own folder, `/home/site/wwwroot`, so it must be outside it. |
| `DATABASE_PATH`                  | `/home/data/didsheeat.db` | The database file. It overrides the one in `DATA_DIR`.                                                                              |
| `SCM_DO_BUILD_DURING_DEPLOYMENT` | `false`                   | The zip is already built.                                                                                                           |
| `PUBLIC_URL`                     | `https://didsheeat.com`   | Where people open the site. Links in mail start with it.                                                                            |
| `VISITOR_HEADER`                 | set, to one header's name | The header in which Cloudflare names the visitor's address. The script checks only that it is set.                                  |

Also set:

| Setting          | What it is for                                             |
| ---------------- | ---------------------------------------------------------- |
| `SQLITE_JOURNAL` | The journal mode the database must use. Not read yet: #21. |

Backups need this one. It is not set yet, and `scripts/deploy.sh` does not check it.

| Setting                | What it is                                                                                                                                               |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BACKUP_CONTAINER_URL` | `https://didsheeatbackups.blob.core.windows.net/database`, where backups are kept. Not a secret. Without it no backup is taken. See [Backups](#backups). |

Signing in with Google needs these two. Neither is set yet, and `scripts/deploy.sh` does not check them.

| Setting                | What it is                                                                                                                |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `GOOGLE_CLIENT_SECRET` | Secret. The client secret of the website's client at Google. Set it with `scripts/set-key.ps1 Google`.                    |
| `GOOGLE_CLIENT_ID`     | The website's client id at Google, a public value (issue #39). It turns signing in with Google on; without it, it is off. |

- **Set `GOOGLE_CLIENT_SECRET` first, then `GOOGLE_CLIENT_ID`.** Each change restarts the app, and the server does not start with the id alone. Remove the id to turn it off again.
- **The owner enters the secret:** `pwsh -NoProfile -File scripts/set-key.ps1 Google`, which asks for it at a hidden prompt. How Google shows and replaces a secret: https://support.google.com/cloud/answer/15549257, read 2026-12-22.
- **Before the id is set, the website's client at Google must have `https://didsheeat.com/google-sign-in` as an authorised redirect URI.** The server names that address from `PUBLIC_URL`, and it must match exactly.

Azure sets `PORT` itself, and `IDENTITY_ENDPOINT` and `IDENTITY_HEADER` once the web app has a managed identity. `IDENTITY_HEADER` is a secret: never print it.

- **Never turn on SQLite's WAL mode here.** `/home` is a network disk, and WAL needs shared memory that a network disk cannot give. The server sets no journal mode, so SQLite uses its default, a rollback journal. That has not been observed on this host yet.
- **List setting names only, never values:** `az webapp config appsettings list -g didsheeat -n didsheeat --query "[].name"`
- **Pass `--output none` to `az webapp config appsettings set`,** so it never prints settings back.
- **Never pass a key on a command line.** It lands in shell history. Read it from a hidden prompt or a file outside any repository.

## Deploying

`bash scripts/deploy.sh` from Git Bash on Windows, signed in to `az`. Add `--dry-run` for everything except the upload; it lists every reason a real deploy would be refused and exits non-zero if there is one. `--dry-run <branch>` does the same for another branch on GitHub, such as a pull request's, and always ends in a refusal because the branch is not `main`.

**What is uploaded is built from the commit that `refs/heads/main` of `https://github.com/kindyj/didsheeat.git` is at.** The script fetches that commit from that address into a new temporary folder and builds only there. The checkout it is run from supplies the script and nothing else: its branch, its files, its commits and its `origin` play no part. Git runs without the settings of the shell, the user or the PC.

1. Fetches the commit and prints its id, date and subject. Refuses if its own file differs from `scripts/deploy.sh` in that commit.
2. Reads the subscription `az` is signed in to and names it in every later `az` call. Refuses unless the web app `didsheeat` there has the address `didsheeat.azurewebsites.net` and serves `didsheeat.com`.
3. Refuses while the five-minute average `MemoryPercentage` of the web app's plan is 85% or more, a setting above is wrong, the web app has a startup command, or the direct address does not answer 403.
4. In the temporary folder: `npm ci`, then the four checks, the last of which builds the website for the zip. Fails if a committed file has changed or a new file is not ignored. The folder is deleted when the script ends, except the zip of a finished dry run.
5. Builds the zip with `scripts/deploy-package.sh`, unpacks it, and starts the server from it on this PC. CI does this step too, on Linux.
6. Fetches `main` from GitHub again and refuses if it is no longer at that commit. Then it uploads the zip and waits for `https://didsheeat.scm.azurewebsites.net/api/deployments` to report status 4, which is success.
7. Waits for https://didsheeat.com to show the new build in its `<meta name="build">` tag, which is the commit and the time it was packaged, then checks `/api/health` and that the direct address still answers 403.

**Do not deploy within 5 minutes of changing a setting.** The change restarts the app and its deploy service, which cuts off a deploy sent meanwhile.

### Why the zip is already built

The zip holds the server compiled to JavaScript, its production packages, and `client/dist`. Azure unpacks it and runs `npm start`, which the zip's own `package.json` defines as `node server/src/index.js`, so the web app needs no startup command.

- Azure's build would run `npm install` for the whole workspace, Expo's build tools included, on a plan shared with other sites.
- npm links `shared/` into `node_modules`, and a zip cannot carry a link. The packaging puts a compiled copy there instead.
- What was started from the zip on this PC and in CI is what runs on the host. That holds only while every server package is plain JavaScript, so packaging fails on a compiled one.

A package the running server imports belongs in `dependencies` in `server/package.json` or `shared/package.json`. Anything else is left out of the zip.

## Backups

The server saves a copy of the whole database once a day to a private container in Azure Blob Storage, where it is deleted after 30 days. How and why: [`0007-backups.md`](decisions/0007-backups.md).

### Is there a recent backup?

Anybody can ask, without signing in:

```sh
bash scripts/check-backup.sh
```

| Prints                                                                                           | Exit code | Means                                                                           |
| ------------------------------------------------------------------------------------------------ | --------- | ------------------------------------------------------------------------------- |
| `BACKUP IS RECENT: https://didsheeat.com has had a backup within two days.`                      | 0         | The newest backup is at most two days old.                                      |
| `NO RECENT BACKUP: https://didsheeat.com does not say that it has had a backup within two days.` | 1         | It is older, there is none, backups are not set up, or no answer could be read. |

- **Treat anything but the first line with exit code 0 as no backup.** A deploy that changes the database waits until there is one.
- It reads `is_backup_recent` in the answer of `https://didsheeat.com/api/health`. Until the first check after a start of the server has ended, it is `false` although there may be a backup: ask again after a minute.
- The server also writes `NO RECENT BACKUP` to its log every 15 minutes while that is so, with the reason above it. Nothing sends a message about it.

### Setting them up

Not done yet. Each step needs the owner's approval. Run them from Git Bash at the repository's root, signed in to `az`, in this order:

1. Check that the host runs Node 22.16 or later, the first with SQLite's backup API. An older one cannot start this server. Open a shell in the app in the portal, under the web app's Development Tools, SSH (or with `az webapp exec -g didsheeat -n didsheeat`, from Azure CLI 2.90), and run `node --version`.
2. Give the web app an identity, and keep its id:

   ```sh
   export MSYS_NO_PATHCONV=1
   principal_id="$(az webapp identity assign -g didsheeat -n didsheeat --query principalId -o tsv | tr -d '\r')"
   ```

3. See what `azure/backup-storage.json` would create, then create it: the storage account, the container, the rule that deletes after 30 days, a role that can only read and add backups, and that role for the web app. Creating a role needs Owner or User Access Administrator on the resource group.

   ```sh
   az deployment group what-if -g didsheeat --template-file azure/backup-storage.json --parameters webAppPrincipalId="$principal_id"
   az deployment group create -g didsheeat --template-file azure/backup-storage.json --parameters webAppPrincipalId="$principal_id" --query properties.outputs.containerUrl.value -o tsv
   ```

   The second prints the address for the next step. If it says that the principal does not exist, the identity is too new: run it again after a minute.

4. Tell the app where to keep them. This restarts it.

   ```sh
   az webapp config appsettings set -g didsheeat -n didsheeat --output none --settings BACKUP_CONTAINER_URL=https://didsheeatbackups.blob.core.windows.net/database
   ```

5. Wait 5 minutes, then deploy a version that has backups, if the site does not run one.
6. Run `bash scripts/check-backup.sh`. The first backup is taken as the server starts. A new role can take some minutes to work, and the server tries again every 15 minutes.
7. Prove a restore, as below.

The cost, at the prices for Central US on 2026-12-25 (https://prices.azure.com/api/retail/prices): $0.0184 a month for each GB kept, so 30 copies of a 10 MB database cost less than one cent a month, and the server's requests less than one cent more.

### Proving a restore

Restore the newest backup to a spare file, which touches nothing else. In a shell in the app, opened as in step 1 above:

```sh
cd /home/site/wwwroot
node server/src/restore-backup.js 2026-01-02 /tmp/restore-proof.db
rm /tmp/restore-proof.db
```

Give the day of the backup, in UTC. The command downloads it, checks that the file is whole and that this server can run on it, writes it to the given path, checks it again there and prints how many rows each table has. It ends with `RESTORED ... and checked.`, or with `NOT RESTORED:`, the reason and exit code 1. It prints no entry, name or address.

Not yet run on the host, so whether the shell there has the app's settings is not known. If the command says that `BACKUP_CONTAINER_URL` is not set or that there is no managed identity, use the second way below.

### Restoring the live database

**This loses everything recorded since the backup, and brings back what was deleted since.** Ask the owner first.

1. In a shell in the app: `cd /home/site/wwwroot && node server/src/restore-backup.js <day> /home/data/didsheeat.db --replace`. The site can stay up. The database that is replaced is kept beside it, and the command prints its path.
2. Restart the app, so that a backup from an older version gets the migrations it lacks: `az webapp restart -g didsheeat -n didsheeat`.
3. Check https://didsheeat.com/api/health and sign in.
4. Delete the file that was kept once it is certain that it is not needed. It holds everybody's entries.

**The second way, when the app cannot reach its backups or does not run:** the owner downloads the file and gives the command its path in place of the day. The owner first needs the role Storage Blob Data Reader on the storage account, because owning the account does not include reading what is in it.

```sh
az storage blob download --auth-mode login --account-name didsheeatbackups --container-name database --name 2026-01-02.db --file <path>
npx tsx server/src/restore-backup.ts <path> <new file>
```

Keep the file outside any repository, and delete it afterwards.

## Not in place yet

- The first deploy. Until then the site shows Azure's default page.
- `scripts/deploy.sh` has only been run with `--dry-run` and against stand-ins: the real upload and the steps after it are untested.
- The server reading `SQLITE_JOURNAL`: #21.
- Node 24 LTS (#20). The web app runs `NODE|22-lts` until that lands.
- Database backups: built, but [not set up](#setting-them-up), and no real backup or restore has been run (#11).
- Real email: #12, and its key on the host: #17.
