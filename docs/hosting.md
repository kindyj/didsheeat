# Hosting

The site runs on Azure App Service behind Cloudflare. Set up on 2026-12-22.

**Every deploy, and every change to Azure or DNS, needs the owner's approval first** (see `CLAUDE.md`). The one exception is a deploy by the daily manager agent under [Unattended deploys](#unattended-deploys).

## The app and Cloudflare

- Web app **`didsheeat`** in resource group **`didsheeat`** (Central US), Linux, Node 22. It runs on the plan `asp-certdrill` in resource group `Database`, shared with the owner's other apps by the owner's decision, so it shares that plan's CPU and memory. HTTPS only, minimum TLS 1.2, HTTP/2, always on, FTPS disabled.
- **https://didsheeat.com** reaches the app through Cloudflare's proxy. Visitors get Cloudflare's certificate.

| Record  | Name                     | Points to                                                                                                                     | Proxied |
| ------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------- | ------- |
| TXT     | `asuid`                  | the app's domain verification id, which proves ownership to Azure                                                             | no      |
| CNAME   | `didsheeat.com`          | `didsheeat.azurewebsites.net`                                                                                                 | yes     |
| CNAME   | `www`                    | `didsheeat.com`; a redirect rule answers `http://www.*` and `https://www.*` with a 301 to the same path and query on the root | yes     |
| TXT     | `resend._domainkey.mail` | DKIM for the sending domain `mail.didsheeat.com` at Resend                                                                    | no      |
| MX, TXT | `send.mail`              | Resend's bounce address and SPF                                                                                               | no      |
| CNAME   | `rsend.mail`             | Resend                                                                                                                        | no      |
| MX      | `didsheeat.com`          | `route1.mx.cloudflare.net`, `route2.mx.cloudflare.net` and `route3.mx.cloudflare.net`, Cloudflare's Email Routing             | no      |
| TXT     | `didsheeat.com`          | SPF for Cloudflare's Email Routing                                                                                            | no      |
| TXT     | `cf2024-1._domainkey`    | DKIM for Cloudflare's Email Routing                                                                                           | no      |

- **Mail to `contact@didsheeat.com` is forwarded to the owner's mailbox** by Cloudflare's Email Routing, turned on on 2026-12-30.
- **`didheeat.com` is a second name that only redirects.** It is its own zone at Cloudflare, registered there on 2026-12-27. Proxied `A` records for the root and `www` hold the placeholder address `192.0.2.1`, and one redirect rule answers every request with a 301 to the same path and query on `https://didsheeat.com`. Nothing of it reaches Azure, and the app is not served under that name.
- **Every answer under `/api` carries `Cache-Control: no-store`,** set in one place in `server/src/app.ts`. Of the website's own files only the service worker gets it (`server/src/web-export.ts`).
- **Never give Cloudflare a rule that caches `/api`.**
- **Every answer carries the headers in `server/src/response-headers.ts`.** Their policy lets a page use only what the site itself serves, so a browser does not run a script that Cloudflare is set to add to pages. `Strict-Transport-Security` is among them when `PUBLIC_URL` starts with `https`.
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

**The owner sets a new or changed setting on the host before the code that reads it merges.** A merge is deployed unattended, and the manager never changes a setting.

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

Backups need this one. `scripts/set-up-backups.sh` set it on 2026-12-27. `scripts/deploy.sh` does not check it.

| Setting                | What it is                                                                                                                                                         |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `BACKUP_CONTAINER_URL` | The address of the container where backups are kept, which `scripts/set-up-backups.sh` sets. Not a secret. Without it no backup is taken. See [Backups](#backups). |

Signing in with Google needs these two. Neither is set yet, and `scripts/deploy.sh` does not check them.

| Setting                | What it is                                                                                                                |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `GOOGLE_CLIENT_SECRET` | Secret. The client secret of the website's client at Google. Set it with `scripts/set-key.ps1 Google`.                    |
| `GOOGLE_CLIENT_ID`     | The website's client id at Google, a public value (issue #39). It turns signing in with Google on; without it, it is off. |

- **Set `GOOGLE_CLIENT_SECRET` first, then `GOOGLE_CLIENT_ID`.** Each change restarts the app, and the server does not start with the id alone. Remove the id to turn it off again.
- **The owner enters the secret:** `pwsh -NoProfile -File scripts/set-key.ps1 Google`, which asks for it at a hidden prompt. How Google shows and replaces a secret: https://support.google.com/cloud/answer/15549257, read 2026-12-22.
- **Before the id is set, the website's client at Google must have `https://didsheeat.com/google-sign-in` as an authorised redirect URI.** The server names that address from `PUBLIC_URL`, and it must match exactly.

`ORIGIN_SECRET`, a secret, and `ORIGIN_CHECK` turn on [the origin check](#the-origin-check). Neither is set yet, and `scripts/deploy.sh` does not check them.

Azure sets `PORT` itself, and `IDENTITY_ENDPOINT` and `IDENTITY_HEADER` once the web app has a managed identity. `IDENTITY_HEADER` is a secret: never print it.

- **Never turn on SQLite's WAL mode here.** `/home` is a network disk, and WAL needs shared memory that a network disk cannot give. The server sets no journal mode, so SQLite uses its default, a rollback journal. That has not been observed on this host yet.
- **List setting names only, never values:** `az webapp config appsettings list -g didsheeat -n didsheeat --query "[].name"`
- **Pass `--output none` to `az webapp config appsettings set`,** so it never prints settings back.
- **Never pass a key on a command line.** It lands in shell history. Read it from a hidden prompt or a file outside any repository.

## Deploying

**The PC needs a Node that `engines` in `package.json` allows: 22.18 or later in the 22 line, or 26. The host runs the 22 line and needs 22.18 or later in it.** Before 22.16 the server does not start, and before 22.18 the tests of the backups fail. Before the first deploy of a version with backups, read both: `node --version` in Git Bash, and [in a shell in the app](#a-shell-in-the-app).

`bash scripts/deploy.sh` from Git Bash on Windows, signed in to `az`. Add `--dry-run` for everything except the upload; it lists every reason a real deploy would be refused and exits non-zero if there is one. `--dry-run <branch>` does the same for another branch on GitHub, such as a pull request's, and always ends in a refusal because the branch is not `main`.

**What is uploaded is built from the commit that `refs/heads/main` of `https://github.com/kindyj/didsheeat.git` is at.** The script fetches that commit from that address into a new temporary folder and builds only there. The checkout it is run from supplies the script and nothing else: its branch, its files, its commits and its `origin` play no part. Git runs without the settings of the shell, the user or the PC.

1. Fetches the commit and prints its id, date and subject. Refuses if its own file differs from `scripts/deploy.sh` in that commit.
2. Reads the subscription `az` is signed in to and names it in every later `az` call. Refuses unless the web app `didsheeat` there has the address `didsheeat.azurewebsites.net` and serves `didsheeat.com`.
3. Refuses while the five-minute average `MemoryPercentage` of the web app's plan is 85% or more, a setting above is wrong, the web app has a startup command other than `node server/src/index.js`, or the direct address does not answer 403.
4. In the temporary folder: `npm ci`, then the four checks, the last of which builds the website for the zip. Fails if a committed file has changed or a new file is not ignored. The folder is deleted when the script ends, except the zip of a finished dry run.
5. Builds the zip with `scripts/deploy-package.sh`, unpacks it, and starts the server from it on this PC. CI does this step too, on Linux.
6. Fetches `main` from GitHub again and refuses if it is no longer at that commit. Then it uploads the zip and waits for `https://didsheeat.scm.azurewebsites.net/api/deployments` to report status 4, which is success.
7. Waits for https://didsheeat.com to show the new build in its `<meta name="build">` tag, which is the commit and the time it was packaged, then checks `/api/health` and that the direct address still answers 403.

**Do not deploy within 5 minutes of changing a setting.** The change restarts the app and its deploy service, which cuts off a deploy sent meanwhile.

### A shell in the app

In the portal, under the web app's Development Tools, SSH. Or, from Azure CLI 2.90, `az webapp exec -g didsheeat -n didsheeat`.

### Why the zip is already built

The zip holds the server compiled to JavaScript, its production packages, and `client/dist`. With no startup command, Azure unpacks it and runs `npm start`, which the zip's own `package.json` defines as `node server/src/index.js`. The web app has no startup command yet; #206 sets it.

The script allows one startup command, `node server/src/index.js`, and refuses any other. It is there by the owner's decision on #83, to run `node` directly: on 2026-12-30, with the server started through `npm start`, the stop signal did not reach it. That npm is the cause is likely, not proven.

- Azure's build would run `npm install` for the whole workspace, Expo's build tools included, on a plan shared with other sites.
- npm links `shared/` into `node_modules`, and a zip cannot carry a link. The packaging puts a compiled copy there instead.
- What was started from the zip on this PC and in CI is what runs on the host. That holds only while every server package is plain JavaScript, so packaging fails on a compiled one.

A package the running server imports belongs in `dependencies` in `server/package.json` or `shared/package.json`. Anything else is left out of the zip.

## Unattended deploys

**The daily manager agent may deploy without asking when every condition below is met.** It works from a clean clone on `main` at `origin/main`, and runs `bash scripts/deploy.sh` with no flag. Nothing else deploys: never `scripts/deploy-package.sh` by hand, never `az webapp deploy`. The script's own refusals, under [Deploying](#deploying), stand and are never waived. Any other deploy, by anyone, needs the owner's approval first.

**This section is read at the commit that is live,** with `git show <live commit>:docs/hosting.md`, so that a change still waiting cannot alter the rules that judge it. While the file at that commit has no such section, there is no unattended deploy, so the first deploy that carries this section is the owner's.

### Conditions

**All of them must be met. A condition that cannot be decided by its command counts as not met.**

**The conditions are checked for one commit, `<checked commit>`:** `git rev-parse origin/main`, straight after `git fetch origin`. Every command below uses that id.

- **What is live is read, never worked out from a time.** `curl -s --compressed https://didsheeat.com/ | grep -o '<meta name="build"[^>]*>'` prints the build the site runs: the commit, a dash and the time it was packaged. The 40 characters before the dash are `<live commit>`. If it cannot be read, there is no deploy.
- **The live commit is on `main`.** `git merge-base --is-ancestor <live commit> <checked commit>` exits 0.
- **The clone is clean and at the tip.** `git status --porcelain` prints nothing, `git branch --show-current` prints `main`, and `git rev-parse HEAD` prints `<checked commit>`.
- **A merge is waiting.** `git log --oneline <live commit>..<checked commit>` prints at least one line.
- **CI passed on that commit.** `gh run list --repo kindyj/didsheeat --workflow ci.yml --branch main --event push --limit 1 --json conclusion,headSha` shows the newest run of CI for a push to `main`: `success`, on `<checked commit>`.
- **The site is healthy.** All of these:
  - `curl -s -o /dev/null -w "%{http_code}" https://didsheeat.com/` prints 200.
  - `curl -s https://didsheeat.com/api/health` prints JSON whose `status` is `ok`.
  - `curl -s -o /dev/null -w "%{http_code}" https://didsheeat.com/api/babies` prints 401.
  - `curl -s -o /dev/null -w "%{http_code}" https://didsheeat.azurewebsites.net/` prints 403.
- **No deployment is running, and the last one succeeded.** `az webapp log deployment list -g didsheeat -n didsheeat --query "[0].[status,complete]" -o tsv` prints `4` and `true`, each on its own line. The only exceptions are the two deploys under [After a failed deploy](#after-a-failed-deploy), which may find `3` in place of `4`. `complete` must be `true` for every deploy.
- **Node on the PC is 22.18 or later in the 22 line, or 26,** as `engines` in `package.json` allows: `node --version`.
- **A change to the database waits for a recent backup.** When `git diff --no-renames --name-only <live commit> <checked commit>` lists `server/src/migrations.ts`, `server/src/first-migrations.ts` or `server/src/ports/sqlite-database.ts`, `git show <live commit>:scripts/check-backup.sh | bash` prints `BACKUP IS RECENT` and exits 0. That is the script of [Is there a recent backup?](#is-there-a-recent-backup) as it is at the live commit, so that a change still waiting cannot alter the check that judges it. These hold the schema and the opening of the database, and a migration runs against the live database as the new version starts. A pull request that moves the schema or the opening of the database into another file adds that file to this line in the same pull request.

**No changed file makes a deploy wait for the owner.** There is no hold list ([`0018-no-hold-list.md`](decisions/0018-no-hold-list.md)): when every condition above is met, the deploy sends all of `main`, whatever files changed.

**The script sends the commit that was checked.** Its first step prints `Commit <id>`, the commit it will build and send. Run the script where its output can be read as it comes. If that id is not `<checked commit>`, stop the script at once, before it prints `== Upload`, and do not deploy in this run.

### After the deploy

**Check again.** Make the checks of step 7 under [Deploying](#deploying) and every health read above, and read what is live again from the build tag: it must be `<checked commit>`. A check that gives the wrong answer here is a failed deploy.

### After a failed deploy

**A deploy has failed when the script printed `== Upload` and then ended with `DEPLOY FAILED` or any exit code but 0, or was cut off, or when a check under [After the deploy](#after-the-deploy) gives the wrong answer.** A stop before `== Upload` changed nothing on the host: it is a refusal, not a failure.

**The manager keeps a record.** Before the script starts, it writes down `<checked commit>` in its own notes, which are kept outside this repository. When the script and the checks have ended it writes down the result, and before it retries, that the retry is used. A note without a result is a failed deploy. A run that cannot read the notes treats a failed deploy as open and its retry as used. `<failed commit>` is the commit in that note.

**The manager pages the owner, finds the cause and fixes it.** It reads the deploy's output and the host's record of the deployment (`az webapp log deployment list -g didsheeat -n didsheeat`), and fixes the cause through a normal reviewed pull request.

While a failed deploy is open, it deploys only in these two ways, and every condition above applies to both:

1. **One retry, of `<failed commit>`, in the same run as the failure, only when the host did not answer.** `<checked commit>` must be `<failed commit>`, and the script's last line must be one of these two:
   - `DEPLOY FAILED: Azure did not report success within 600 seconds: https://didsheeat.scm.azurewebsites.net/api/deployments`
   - `DEPLOY FAILED: https://didsheeat.com/api/health did not answer.`

   The condition on the last deployment then reads: `complete` is `true`, so that no deployment is still running, with status `3` or `4`. If what is live is by then `<failed commit>`, nothing is waiting and there is no retry.

2. **In a later run, a deploy of a `<checked commit>` that holds the fix.** The manager's notes name `<fix commit>`, the merge of the reviewed pull request that fixed the cause, written down when it merged. `git merge-base --is-ancestor <failed commit> <fix commit>` and `git merge-base --is-ancestor <fix commit> <checked commit>` both exit 0. `<fix commit>` must not be `<failed commit>`: a deploy of the fix that itself fails needs a new fix, merged after that failure. When a deploy fails, the notes drop `<fix commit>`, so that an old one is never used for a new failure. Without a `<fix commit>` in the notes there is no such deploy.

- **A failed deploy is closed when a deploy succeeds:** the script exits 0 and every check under [After the deploy](#after-the-deploy) passes. It is also closed when a later run finds that what is live is the failed commit or holds it, and that the site is healthy: `git merge-base --is-ancestor <failed commit> <live commit>` exits 0, the last deployment's status is `4` with `complete` `true`, and every health read under [Conditions](#conditions) passes. That covers a deploy by the owner since, and a deploy that did reach the site. Nothing else closes it.
- **When the site is not healthy after a failed deploy, the conditions are not met, and the fix is the owner's to deploy.**
- **It never restarts the app, never rolls back and never changes a setting.** Rolling back includes putting an older build back and restoring a backup.

## The origin check

**With the setting `ORIGIN_SECRET`, the server refuses every request that does not carry that value in the header `X-Origin-Auth`.** A rule at Cloudflare puts the header on each request, so neither the website nor the iPhone app sends it. Without the setting nothing is checked. The code is in `server/src/origin-check.ts`.

**The check is off until the owner turns it on.** Every step below is the owner's. Neither setting has to be there before a merge or a deploy.

- **A refusal** is a 403 with `{"error":"Refused."}`, the headers of every other answer and `Cache-Control: no-store`. It comes before everything but those headers: no body is read, no file is sent and no attempt is counted. It is not logged.
- **`GET /api/health` is answered without the header,** that path and method only. It says nothing that it does not tell everybody already.

| Setting         | What it is                                                                                                                                                 |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ORIGIN_SECRET` | Secret. 32 or more letters, digits, `-` and `_`. While it is being changed, two such values with only a comma between them: either is taken.               |
| `ORIGIN_CHECK`  | `report`, or not set. With `report` nothing is refused, and `/api/health` says how many requests would have been, as `requests_origin_check_would_refuse`. |

**The server does not start with any other value, or with `ORIGIN_CHECK` alone,** and names the setting without its value. So set or remove the two in one change: on the web app's page in the Azure portal, Settings, Environment variables, edit both, then Apply once. That also keeps the secret off every command line.

**The count** starts at 0 each time the server starts. Requests for `/api/health` are not in it, with or without the header, so that reading it does not change it and the host's own do not hide the others.

### What the host asks for itself

These requests do not pass Cloudflare, so they come without the header. Microsoft's pages were read on 2027-01-01.

- **At a start,** App Service asks for `/robots933456.txt` until the server answers. A 403 does no harm: it takes "any response from the container at this endpoint (even error codes such as 404 or 502) as an indication that the container is ready", unless `WEBSITE_WARMUP_STATUSES` is set (https://learn.microsoft.com/en-us/azure/app-service/reference-app-settings). Never set that one while the check is on.
- **Always On** asks for `/` every five minutes, so that the app is not unloaded for want of requests (https://learn.microsoft.com/en-us/azure/app-service/configure-common). The page asks for no particular status. Whether these requests reach the server here is not known.
- **Health check** is a feature of App Service that is off until it is given a path, and then needs an answer from 200 to 299 (https://learn.microsoft.com/en-us/azure/app-service/monitor-instances-health-check). Whether it has a path on this web app is not recorded here. With `/api/health` it goes on working. Any other path would be refused.

In report mode the first two are counted, when they reach the server: a few at each start, and at most 12 an hour.

### Turning it on

1. Deploy a version that has the check, if the site does not run one.
2. Check these first, and do not go on until all of them are so:
   - In the Azure portal, on the web app's page: under Monitoring, Health check is off or has the path `/api/health`; under Settings, Environment variables, there is no `WEBSITE_WARMUP_STATUSES`.
   - At Cloudflare, in the zone `didsheeat.com`, under SSL/TLS: on Overview the encryption mode is Full (strict), and on Edge Certificates Always Use HTTPS is on.
3. Make the secret in Git Bash. This puts 64 letters and digits on the clipboard and prints nothing. Keep it in a password manager. Once it is stored there, in the rule of step 4 and in the setting of step 5, copy something else, and clear the clipboard history too, if Windows keeps one (Windows key and V).

   ```sh
   openssl rand -hex 32 | tr -d '\r\n' | clip.exe
   ```

4. Make the rule at Cloudflare, in the zone `didsheeat.com`: Rules, Overview, Create rule, Request Header Transform Rule (https://developers.cloudflare.com/rules/transform/request-header-modification/create-dashboard/, read 2027-01-01).
   - When incoming requests match: a custom filter expression, `(http.host eq "didsheeat.com" and ssl)`. `ssl` is true for a request that came over https (https://developers.cloudflare.com/ruleset-engine/rules-language/fields/reference/ssl/).
   - Modify request header: **Set static**, header name `X-Origin-Auth`, and the secret as the value. Setting a header ends by "overwriting its previous value or adding a new header to the request" (https://developers.cloudflare.com/rules/transform/request-header-modification/), so the server gets the rule's value whatever a request came with.
   - Deploy, not Save as Draft.
5. Set `ORIGIN_SECRET` to the secret and `ORIGIN_CHECK` to `report`, in one change. The site restarts.
6. Read the count:

   ```sh
   curl -s https://didsheeat.com/api/health
   ```

   When `requests_origin_check_would_refuse` is in the answer, the new settings are in use. Open the site and the iPhone app, go through some screens, and read it again. Then read it once more a day later.
   - **The rule works** when the count rises by no more than the host's own requests, above.
   - **It does not** when the count rises with each screen opened. Check that the rule is deployed, and its expression, header name and value. Nobody is refused meanwhile.
   - **When it rises in any other way,** leave `ORIGIN_CHECK` at `report`, and do not go on to step 7 until the cause is known.

7. Once the rule works, remove `ORIGIN_CHECK` and leave `ORIGIN_SECRET`. The site restarts, and from then on the check refuses.
8. When `requests_origin_check_would_refuse` is no longer in the answer of step 6, open the site and the iPhone app. If either is refused, go [back](#turning-it-off).

Do not deploy within 5 minutes of a change to a setting, as under [Deploying](#deploying).

### Changing the secret

1. Make a new one, as in step 3 above.
2. Set `ORIGIN_SECRET` to the old value, a comma and the new one, with no space. Wait 5 minutes for the restart. Both are taken now.
3. Put the new value in Cloudflare's rule, and deploy the rule. Open the site. If it is refused, put the old value back in the rule, and start this step again.
4. In one change, set `ORIGIN_SECRET` to the new value alone and `ORIGIN_CHECK` to `report`. Read the count as in step 6 above: it rises with each screen if the rule still sends the old value.
5. Remove `ORIGIN_CHECK`, as in steps 7 and 8 above.

### Turning it off

Remove both settings in one change. The site restarts and refuses nobody. From Git Bash, signed in to `az`:

```sh
az webapp config appsettings delete -g didsheeat -n didsheeat --setting-names ORIGIN_SECRET ORIGIN_CHECK --output none
```

Leave Cloudflare's rule as it is: without the settings the server does not read the header. Never remove the rule first.

## Backups

The server saves a copy of the whole database once a day to a private container in Azure Blob Storage, where a rule deletes it once it is more than 30 days old. How and why: [`0007-backups.md`](decisions/0007-backups.md).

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
- It reads `is_backup_recent` in the answer of `https://didsheeat.com/api/health`. Just after a start of the server it can be `false` although there is a backup, because the first check has not ended or has failed. While no backup is known to be recent, the server checks again 10 seconds, 30 seconds, 1, 2 and 4 minutes after one another: ask again every minute, and take `false` as the answer only 10 minutes after the start.
- **The check can go on saying that a backup is recent for up to two days after the daily backup starts to fail.** The server writes the reason of each failure to its output, which is its log, at once. On 2026-12-27 the host kept none of that output, because the web app's application logging was off, and the refused requests of that day were read in Azure instead, from the storage account's `Transactions` metric, split by `ApiName`, `ResponseType` and `Authentication`.
- The server also writes `NO RECENT BACKUP` to its output at each check while that is so, which is every 15 minutes and more often just after a start, with the reason above it. After a backup that failed it waits an hour before it tries again. Where the failures of 2026-12-27 were read is in the point above.

### Setting them up

Done: steps 2 to 5 on 2026-12-27, and steps 6 and 7 on 2026-12-30. Step 1, reading the host's Node version, is not recorded as done. The steps stay here as the record of how. Each step needs the owner's approval. Run them from Git Bash at the repository's root, signed in to `az`, in this order:

1. Read the host's Node version, as under [Deploying](#deploying).
2. See what would be created, then create it. Creating a role needs Owner or User Access Administrator on the resource group.

   ```sh
   bash scripts/set-up-backups.sh --dry-run
   bash scripts/set-up-backups.sh
   ```

   The script gives the web app an identity and creates what is in `azure/backup-storage.json`: the storage account, the container, the rule that deletes files more than 30 days old, and a role with which the web app can list backups and add one. Then it checks that the storage account is in the resource group, and last it sets `BACKUP_CONTAINER_URL`, which restarts the site. It stops at the first error, says `NOT SET UP`, and can be run again. If Azure says that the principal does not exist, the identity is too new: run it again after a minute.

3. Protect the storage account from being deleted by mistake. The lock covers the account, not the backups in it, which the 30-day rule still deletes.

   ```sh
   export MSYS_NO_PATHCONV=1
   account="$(az storage account list -g didsheeat --query "[?starts_with(name, 'didsheeat')].name | [0]" -o tsv | tr -d '\r')"
   az lock create --name keep-backups --lock-type CanNotDelete -g didsheeat --resource-type Microsoft.Storage/storageAccounts --resource "$account"
   ```

4. Deploy a version that has backups, if the site does not run one.
5. Run `bash scripts/check-backup.sh`. The first backup is taken as the server starts. A new role can take some minutes to work. On 2026-12-27 the web app's new role took between 64 and 79 minutes. The server asks for the list again every 15 minutes, and tries an upload again an hour after one that failed.
6. Check that the web app can list backups and cannot read one. In [a shell in the app](#a-shell-in-the-app), with the day of a backup that is there. It has to be a shell in the app's own container: on 2026-12-27 the deploy service's container had `BACKUP_CONTAINER_URL` but no `IDENTITY_ENDPOINT`, so no token could be asked for there.

   ```sh
   token="$(printf 'x-identity-header: %s' "$IDENTITY_HEADER" | curl -s -H @- "$IDENTITY_ENDPOINT?resource=https://storage.azure.com/&api-version=2019-08-01" | node -p 'JSON.parse(require("fs").readFileSync(0)).access_token')"
   ask() { printf 'Authorization: Bearer %s' "$token" | curl -s -o /dev/null -w '%{http_code}\n' -H @- -H 'x-ms-version: 2023-11-03' "$BACKUP_CONTAINER_URL$1"; }
   ask '?restype=container&comp=list'
   ask /2026-01-02.db
   ```

   The first must print `200` and the second `403`. Run on the host on 2026-12-30, in the app's own shell: the list answered `200` and a read of that day's backup `403`. If a shell lacks these settings, both print something else, and that proves nothing.

7. Prove a restore, as below.

The cost, at the prices for Central US on 2026-12-25 (https://prices.azure.com/api/retail/prices): $0.0184 a month for each GB kept, so 30 copies of a 10 MB database cost less than one cent a month, and $0.05 for 10,000 uploads or lists, so the server's requests cost about 2 cents a month.

### Downloading a backup

Only the owner can, and only while they have a role for it. Owning the storage account does not include reading what is in it. From Git Bash:

1. Take the role. It can need some minutes to work. It is given on the resource group, because the lock on the storage account would keep it from being removed there.

   ```sh
   export MSYS_NO_PATHCONV=1
   group="$(az group show -n didsheeat --query id -o tsv | tr -d '\r')"
   me="$(az ad signed-in-user show --query id -o tsv | tr -d '\r')"
   az role assignment create --role "Storage Blob Data Reader" --assignee-object-id "$me" --assignee-principal-type User --scope "$group"
   ```

2. List the backups, and choose one by the time it was created as well as by its name. The two should be of the same day. A file created on another day than its name says is no backup. When a day has two, such as `2026-01-02.db` and `2026-01-02-2.db`, download and [prove](#proving-a-restore) both, and compare their times, sizes and rows before choosing. After a suspected break-in, choose one created before it.

   ```sh
   account="$(az storage account list -g didsheeat --query "[?starts_with(name, 'didsheeat')].name | [0]" -o tsv | tr -d '\r')"
   az storage blob list --auth-mode login --account-name "$account" --container-name database --query "[].{name:name, created:properties.creationTime, bytes:properties.contentLength}" -o table
   ```

3. Download it to a folder outside any repository. Restore there too.

   ```sh
   az storage blob download --auth-mode login --account-name "$account" --container-name database --name 2026-01-02.db --file <backup file>
   ```

4. Give the role back, at once. This works in a new window too. The last command lists who still has it, and must print nothing.

   ```sh
   export MSYS_NO_PATHCONV=1
   group="$(az group show -n didsheeat --query id -o tsv | tr -d '\r')"
   me="$(az ad signed-in-user show --query id -o tsv | tr -d '\r')"
   az role assignment delete --role "Storage Blob Data Reader" --assignee "$me" --scope "$group"
   az role assignment list --role "Storage Blob Data Reader" --scope "$group" --query "[].principalName" -o tsv
   ```

The file holds everybody's entries. Delete it when the restore is done.

### Proving a restore

Download the newest backup, and restore it to a new file on the PC, which touches nothing else. Use Node 26, or 22.18 or later in the 22 line:

```sh
npx tsx server/src/restore-backup.ts <backup file> <new file>
```

The new file belongs outside any repository, as the backup does.

The command checks that the file is whole and that this server can run on it, empties the tables of sessions and mailed links in a copy, writes the copy to the given path, checks it again there and prints how many rows each table has. It ends with `RESTORED ... and checked.`, or with `NOT RESTORED:`, the reason and exit code 1. It prints no entry, name or address. Delete both files afterwards, and the empty one beside the new file with `.nothing-before-` in its name.

### Restoring the live database

**This loses every entry recorded since the backup, and brings back entries deleted since.** Ask the owner first. The same steps apply when the server does not start because the database file is damaged. They have not been run on the host yet.

**The site stays closed from step 2 to step 8.** Do not open it before step 7 is done.

Run the `az` commands in Git Bash at the repository's root, after `export MSYS_NO_PATHCONV=1`.

1. Download the backup, and prove it as above.
2. Close the site. The deploy service and the shell have rules of their own and stay open.

   ```sh
   az webapp config access-restriction add -g didsheeat -n didsheeat --rule-name closed-4 --action Deny --ip-address 0.0.0.0/0 --priority 1 --output none
   az webapp config access-restriction add -g didsheeat -n didsheeat --rule-name closed-6 --action Deny --ip-address ::/0 --priority 2 --output none
   curl -s -o /dev/null -w '%{http_code}\n' https://didsheeat.com/api/health
   ```

   Go on only when the last prints `403`. Note the time in UTC, as `date -u` prints it: step 5 may need it.

3. Stop backups, then give the server an empty database elsewhere, so that it runs and has the live file closed. In this order, or the empty one could be saved as today's backup.

   ```sh
   az webapp config appsettings delete -g didsheeat -n didsheeat --setting-names BACKUP_CONTAINER_URL --output none
   az webapp config appsettings set -g didsheeat -n didsheeat --output none --settings DATABASE_PATH=/home/data/restore/spare.db
   ```

4. Wait 5 minutes. Then send the backup to the host, outside the site's own files:

   ```sh
   az webapp deploy -g didsheeat -n didsheeat --type static --src-path <backup file> --target-path /home/data/restore/backup.db --restart false --clean false
   ```

5. In [a shell in the app](#a-shell-in-the-app), check that the server uses the spare: `ls /home/data/restore` must list `spare.db`. Then restore:

   ```sh
   cd /home/site/wwwroot
   node server/src/restore-backup.js /home/data/restore/backup.db /home/data/didsheeat.db --replace
   ```

   It moves the old file aside as it is, even a damaged one, and prints its new path and the time after `The database from before the restore:`. The path ends in `.replaced-` and a number. Without an old file it prints `there was none`. A `WARNING` names a file to delete in step 9. If it says `NOT RESTORED`, nothing was changed, and the message says why. Every session has ended and no link that was mailed works any more, so everybody signs in again.

   **If a `.replaced-` or `.nothing-before-` file from an earlier incident is in `/home/data`, move it to another folder first.** `ls -a /home/data` shows them, with the time in UTC in the name.

   **If the command was cut off, its output was lost or another backup is to be restored, run it again.**

   - First make sure that the earlier run has ended: `ps aux | grep '[r]estore-backup'` must print nothing. If the command then says that another restore has not ended, delete the file it names and run it again.
   - To restore another backup after step 6, do step 3 again first and wait 5 minutes.
   - If the site has been opened since, start again from step 2, with a new time.

   When an earlier run has already replaced the live file, the command changes nothing and lists each kept file with its time. The one from before the restore is the oldest since the time noted in step 2. Name it, and the command goes on with it and prints its path again:

   ```sh
   node server/src/restore-backup.js /home/data/restore/backup.db /home/data/didsheeat.db --replace --keep /home/data/didsheeat.db.replaced-<number>
   ```

   What the earlier run had put in place then gets a name with `.set-aside-` and a number, and is not used again. If every kept file is older than step 2, move them to another folder and run the command without `--keep`. If there was no database before the restore, an empty file with `.nothing-before-` in its name says so, and no `--keep` is needed.

6. Give the server the restored database. It then makes the changes that a backup from an older version lacks.

   ```sh
   az webapp config appsettings set -g didsheeat -n didsheeat --output none --settings DATABASE_PATH=/home/data/didsheeat.db
   ```

7. **End every password, then settle who belongs in each household.** Do this after every restore. Wait until the server has restarted. In the shell, first end every password and Google link, so that each caregiver chooses a new password by mail:

   ```sh
   node - /home/data/didsheeat.db <<'JS'
   const { existsSync } = require('node:fs');
   const { DatabaseSync } = require('node:sqlite');
   const [, , live] = process.argv;
   if (!existsSync(live)) throw new Error(`There is no file at ${live}.`);
   new DatabaseSync(live).exec(`
     BEGIN IMMEDIATE;
     UPDATE caregivers SET password_hash = 'scrypt$32768$8$3$' ||
       substr(hex(randomblob(16)), 1, 22) || '$' || substr(hex(randomblob(32)), 1, 43);
     DELETE FROM google_identities;
     COMMIT;
   `);
   console.log('PASSWORDS ENDED');
   JS
   ```

   Go on only when it prints `PASSWORDS ENDED`. Then list every household with its caregivers. Each line has the caregiver's id, when they joined and their address. The app holds no names of caregivers.

   ```sh
   cd /home/site/wwwroot
   node server/src/household-caregivers.js /home/data/didsheeat.db list
   ```

   The owner of the site goes through the whole list by hand, asking the households where needed. For a caregiver who should not be in a household, use the id from the list and one of these. They do what the app does, by the same code:

   ```sh
   node server/src/household-caregivers.js /home/data/didsheeat.db remove <id>
   node server/src/household-caregivers.js /home/data/didsheeat.db delete-account <id>
   node server/src/household-caregivers.js /home/data/didsheeat.db make-owner <id>
   ```

   - `remove` moves the caregiver into a household of their own. Their account stays.
   - `delete-account` deletes the account. With the last caregiver of a household it deletes the household and everything in it.
   - The owner of a household with others in it cannot be removed or deleted. First make another caregiver its owner with `make-owner`.
   - `NOTHING WAS CHANGED` is followed by the reason.

   List them again at the end, and do step 8 only when the list is right. The kept file is not needed for this step. It is kept only as a record until step 9.

8. Open the site, and turn backups on again once it answers. `--action Deny` is needed: without it the command looks for a rule that allows.

   ```sh
   az webapp config access-restriction remove -g didsheeat -n didsheeat --rule-name closed-4 --action Deny --output none
   az webapp config access-restriction remove -g didsheeat -n didsheeat --rule-name closed-6 --action Deny --output none
   for _ in $(seq 30); do
     status="$(curl -s -o /dev/null --max-time 20 -w '%{http_code}' https://didsheeat.com/api/health)"
     if [ "$status" = 200 ]; then break; fi
     sleep 10
   done
   if [ "$status" = 200 ]; then
     echo 'THE SITE IS OPEN' && bash scripts/set-up-backups.sh
   else
     echo "THE SITE IS STILL CLOSED: it answers $status. Backups were not turned on." >&2
   fi
   ```

   If it stays closed, apply `azure/origin-access.json` as under [The app and Cloudflare](#the-app-and-cloudflare), which replaces the whole list of rules, and run the commands again from `for` on. Then check that the direct address still answers 403, and sign in.

9. Delete every copy that is no longer needed. Each holds everybody's entries until somebody deletes it.

   - On the host: `/home/data/restore`, and any `/home/data/didsheeat.db.restoring-<number>`, which a restore that was cut off leaves, `/home/data/didsheeat.db.nothing-before-<number>` and `/home/data/didsheeat.db.restore-lock`, which are empty.
   - On the host, once it is certain that it is not needed: `/home/data/didsheeat.db.replaced-<number>` and `/home/data/didsheeat.db.set-aside-<number>`, any file with such a name that ends in `-journal`, `-wal` or `-shm`, and every file that was moved to another folder in step 5.
   - On the PC: the backup that was downloaded, and the file it was proved with.

## Not in place yet

- The server reading `SQLITE_JOURNAL`: #21.
- Node 26 on the host. The code runs on it, and the web app runs `NODE|22-lts` until that setting is changed.
- A restore of the live database. A restore has been proved on a PC, and [the steps for the live one](#restoring-the-live-database) have never been run.
