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

Required before the first deploy. `scripts/deploy.sh` refuses to run while one of these is wrong:

| Setting                          | Value                     | Why                                                                                                                                 |
| -------------------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `HOST`                           | `0.0.0.0`                 | The default accepts connections only from inside the container.                                                                     |
| `DATA_DIR`                       | `/home/data`              | The folder for everything the server writes. A deploy empties the app's own folder, `/home/site/wwwroot`, so it must be outside it. |
| `DATABASE_PATH`                  | `/home/data/didsheeat.db` | The database file. It overrides the one in `DATA_DIR`.                                                                              |
| `SCM_DO_BUILD_DURING_DEPLOYMENT` | `false`                   | The zip is already built.                                                                                                           |

Also set:

| Setting          | What it is for                                                                                   |
| ---------------- | ------------------------------------------------------------------------------------------------ |
| `PUBLIC_URL`     | Where people open the site. Links in mail start with it. Read from the accounts work (#3) on.    |
| `VISITOR_HEADER` | The header in which Cloudflare names the visitor's address. Read from the accounts work (#3) on. |
| `SQLITE_JOURNAL` | The journal mode the database must use. Not read yet: #21.                                       |

Azure sets `PORT` itself.

- **Never turn on SQLite's WAL mode here.** `/home` is a network disk, and WAL needs shared memory that a network disk cannot give. The server sets no journal mode, so SQLite uses its default, a rollback journal. That has not been observed on this host yet.
- **List setting names only, never values:** `az webapp config appsettings list -g didsheeat -n didsheeat --query "[].name"`
- **Pass `--output none` to `az webapp config appsettings set`,** so it never prints settings back.
- **Never pass a key on a command line.** It lands in shell history. Read it from a hidden prompt or a file outside any repository.

## Deploying

`bash scripts/deploy.sh` from Git Bash on Windows, at the repository's root, signed in to `az`. Add `--dry-run` for everything except the upload; it lists every reason a real deploy would be refused and exits non-zero if there is one.

1. Refuses unless on `main`, with nothing uncommitted, at the same commit as GitHub.
2. Refuses while the plan's five-minute average `MemoryPercentage` is 85% or more, or a setting above is wrong.
3. Exports that commit to a temporary folder and works only there: `npm ci`, then the four checks, the last of which builds the website for the zip. The folder is deleted when the script ends, except the zip of a finished dry run.
4. Builds the zip with `scripts/deploy-package.sh`, unpacks it, and starts the server from it on this PC. CI does this step too, on Linux.
5. Repeats the first check, so nothing is uploaded if the checkout or `main` has moved. Then it uploads the zip and waits for `https://didsheeat.scm.azurewebsites.net/api/deployments` to report status 4, which is success.
6. Waits for https://didsheeat.com to show the new build in its `<meta name="build">` tag, which is the commit and the time it was packaged, then checks `/api/health` and that the direct address still answers 403.

**Do not deploy within 5 minutes of changing a setting.** The change restarts the app and its deploy service, which cuts off a deploy sent meanwhile.

### Why the zip is already built

The zip holds the server compiled to JavaScript, its production packages, and `client/dist`. Azure unpacks it and runs `npm start`, which the zip's own `package.json` defines as `node server/src/index.js`, so the web app needs no startup command.

- Azure's build would run `npm install` for the whole workspace, Expo's build tools included, on a plan shared with other sites.
- npm links `shared/` into `node_modules`, and a zip cannot carry a link. The packaging puts a compiled copy there instead.
- What was started from the zip on this PC and in CI is what runs on the host. That holds only while every server package is plain JavaScript, so packaging fails on a compiled one.

A package the running server imports belongs in `dependencies` in `server/package.json` or `shared/package.json`. Anything else is left out of the zip.

## Not in place yet

- The first deploy. Until then the site shows Azure's default page.
- `scripts/deploy.sh` has only been run with `--dry-run` and against stand-ins: the real upload and the steps after it are untested.
- The server reading `SQLITE_JOURNAL`: #21.
- Node 24 LTS (#20). The web app runs `NODE|22-lts` until that lands.
- Database backups: #11.
- Real email: #12, and its key on the host: #17.
