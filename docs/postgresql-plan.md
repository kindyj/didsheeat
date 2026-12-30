# Plan: move the database to PostgreSQL

Step 1 of issue [#175](https://github.com/kindyj/didsheeat/issues/175). It changes no code. Every path, line and count is of commit `542dff8`. The slices below become one issue and one pull request each.

## Decided by Josh (2026-12-29, issue #175)

- **"Every app moves from SQLite to PostgreSQL, one database and one login for each app on a small server the apps share, and this is the top priority on every board. The server was created that day: PostgreSQL 17 in Azure, Central US."**

The issue's reasons: the App Service file share cannot give SQLite the exclusive locks it needs, and SQLite's authors warn against a database file on a network disk. The app's file is on that share.

### What it waits on

"**Waits on** two things, and until both exist the only work here is step 1:"

1. "the database layer in the app standard (the interface, its PostgreSQL implementation, the migrations runner and the test database), which arrives as standard-owned files in an "Adopt version X of the app standard" issue on this board;"
2. "this app's database and its two logins on the shared server, which the owner creates."

**So no slice starts before both exist.** The table under [The slices](#the-slices) also says which of the two each slice uses.

### The issue's rules

- "Plain SQL with parameters, no ORM; every row read back is parsed with zod; every query has a test against a real database."
- "Every transaction runs on one client and takes the app's advisory lock first."
- "The app signs in to the database with its own login, never an administrator's."
- "No test is skipped or weakened to get there, and a missing test database fails the run."
- "Never in one pull request."

### What this plan does not know

**The standard's database layer had not arrived when this was written, and its interface is not guessed at here.** Where a slice says "the layer", its names, its placeholders, how it returns a `bigint`, how it hands a transaction to the work, and what each of the two logins is for are read from the layer when it is here. What PostgreSQL does is stated from general knowledge: the slice that relies on it checks it against the PostgreSQL 17 documentation and with a test.

## Where the code reaches the database

**There is one interface and one implementation of it.** `server/src/ports/database.ts` declares `get`, `all`, `run`, `exec`, `transaction`, `copyTo` and `close`. All but `copyTo` are synchronous. `server/src/ports/sqlite-database.ts` implements it on `node:sqlite`, and `eslint.config.js` (lines 49 to 52 and 235 to 271) lets no other file import that module.

### In the running server and its commands

143 call sites in 36 files, with the implementation itself left out:

| Folder                   | `get` | `all` | `run` | `exec` | `transaction` | `copyTo` | `close` | Total | Files with calls                                                                                                                         |
| ------------------------ | ----- | ----- | ----- | ------ | ------------- | -------- | ------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `server/src/auth/`       | 7     | 0     | 20    | 0      | 5             | 0        | 0       | 32    | `account.ts` 4, `caregivers.ts` 2, `google-accounts.ts` 6, `google-sign-in.ts` 1, `password-reset.ts` 8, `sessions.ts` 6, `sign-up.ts` 5 |
| `server/src/babies/`     | 2     | 2     | 3     | 0      | 2             | 0        | 0       | 9     | `babies.ts` 6, `delete-baby.ts` 2, `erase-entries.ts` 1                                                                                  |
| `server/src/households/` | 4     | 1     | 11    | 0      | 5             | 0        | 0       | 21    | `invitations.ts` 6, `membership.ts` 7, `ownership.ts` 6, `routes.ts` 2                                                                   |
| `server/src/feedings/`   | 4     | 4     | 8     | 0      | 6             | 0        | 0       | 22    | `breast-timers.ts` 7, `feeding-schedules.ts` 5, `feedings.ts` 6, `fortified-recipes.ts` 3, `routes.ts` 1                                 |
| `server/src/diapers/`    | 1     | 2     | 2     | 0      | 2             | 0        | 0       | 7     | `diapers.ts` 6, `routes.ts` 1                                                                                                            |
| `server/src/pumpings/`   | 2     | 3     | 4     | 0      | 4             | 0        | 0       | 13    | `pumping-timers.ts` 6, `pumpings.ts` 6, `routes.ts` 1                                                                                    |
| `server/src/weigh-ins/`  | 1     | 2     | 2     | 0      | 2             | 0        | 0       | 7     | `weigh-ins.ts` 6, `routes.ts` 1                                                                                                          |
| `server/src/stash/`      | 1     | 0     | 0     | 0      | 0             | 0        | 0       | 1     | `stash.ts` 1                                                                                                                             |
| `server/src/health/`     | 1     | 0     | 0     | 0      | 0             | 0        | 0       | 1     | `routes.ts` 1                                                                                                                            |
| `server/src/backups/`    | 7     | 2     | 1     | 2      | 0             | 3        | 4       | 19    | `check-database.ts` 7, `count-sessions.ts` 3, `finish-copy.ts` 2, `restore-backup.ts` 6, `take-backup.ts` 1                              |
| `server/src/` itself     | 2     | 2     | 0     | 4      | 1             | 0        | 2       | 11    | `migrations.ts` 7, `household-caregivers.ts` 3, `shutdown.ts` 1                                                                          |

- **The file is opened in four places:** `server/src/index.ts:32` (the server), `server/src/household-caregivers.ts:35` and `server/src/restore-backup.ts:30` (the owner's two commands), and `server/src/backups/finish-copy.ts:37` and `:41` (the thread that checks a copy).
- **The database is passed along, with no call of their own, by** `server/src/app.ts`, `server/src/ports/index.ts`, `server/src/babies/routes.ts`, `server/src/stash/routes.ts`, `server/src/auth/routes.ts` and `server/src/backups/keep-backups.ts`.
- **40 routes go through `signedIn`** (`server/src/auth/sessions.ts:57`), which reads the caregiver from the database first: 11 in `feedings/`, 7 each in `households/` and `pumpings/`, 4 each in `babies/`, `diapers/` and `weigh-ins/`, 2 in `auth/`, 1 in `stash/`.
- **`server/src/auth/attempts.ts` keeps its counts in memory** and reaches no database.

### In the tests

- **Helpers:** 20 call sites in 6 files of `server/src/testing/`: `backups.ts`, `caregivers.ts`, `hold-write-lock.ts`, `interruptible-database.ts`, `schema-walk.ts`, `test-server.ts`. `backed-up-server.ts` and `running-server.ts` open or name a database file as well.
- **Test files:** 248 call sites in 41 files: `server/src/` itself 48, `ports/` 47, `feedings/` 35, `backups/` 32, `babies/` 30, `households/` 20, `auth/` 16, `weigh-ins/` 8, `pumpings/` 6, `diapers/` 5, `health/` 1.
- **`startTestServer` gives each test a fresh in-memory database.** 41 test files use it. `server/src/households/isolation.test.ts` alone starts one or two for each test, with three tests for each of its 40 routes.
- **`addCaregiver` is synchronous** and is called 95 times in 34 test files.

### Outside `server/src/`

No file there opens the database. These name its file or its settings: `scripts/deploy.sh:174-176`, `scripts/deploy-package.sh:102`, `tooling/deploy-before-upload.test.js:41-42`, `tooling/deploy-scratch-clone.js:63-64`, `tooling/lint-rules.test.js` (the rule about `node:sqlite`) and `docs/hosting.md`. `scripts/check-backup.sh` reads the health answer.

### How to derive the lists again

Run from the root of the repository, on Git Bash:

```sh
# Every file that names SQLite, its file or its settings.
grep -rIil --exclude='.env*' --exclude-dir=node_modules --exclude-dir=dist --exclude-dir=.git \
  -E 'sqlite|DATABASE_PATH|database_path|\.db\b|PRAGMA' .
# Where a database is opened, and every transaction.
grep -rnE 'openSqliteDatabase|DatabaseSync' server/src
grep -rnE 'database\.transaction\(' server/src --include='*.ts' | grep -v test
# Every call. -z reads a file as one line, because the formatter puts `.all(` on a line of its own.
grep -rzoE --include='*.ts' \
  '\b(database|copy|backup|prepared|restored|example|impatient|earlier|first|second|other|fresh|closed_database|migratedDatabase\(\))\s*\.(get|all|run|exec|transaction|copyTo|close)\s*\(' \
  server/src | tr '\0' '\n'
# SQLite's own dialect.
grep -rnE 'INSERT OR|datetime\(|strftime|AUTOINCREMENT|PRAGMA|pragma_|json_|rowid|STRICT|sqlite_schema|sqlite_master|randomblob|GLOB|VACUUM|BEGIN|MAX\(|RETURNING|ON CONFLICT' server/src
grep -rnE '\bis_[a-z]+ = [01]\b|=== 1\b' server/src --include='*.ts'
```

The names before the dot in the fourth search are the variables that hold a database at this commit, and one function that returns one. The counts above are of that pattern, without `server/src/ports/sqlite-database.ts`.

## SQLite's dialect and its PostgreSQL form

**From slice 12 to slice 17 the same statements run on both databases:** on SQLite on the live site and on PostgreSQL in CI. So a statement of a feature gets a form both accept, and only the schema and the two implementations differ.

### In the features' statements

| What                                            | Where                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | PostgreSQL form                                                                                                                                                                                                                                    |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Placeholders `?`                                | Every statement that takes a value                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `$1`, `$2` ... on the wire. Whether the layer translates `?` or the statements change depends on the layer. No statement has a `?` that is anything but a placeholder.                                                                             |
| `MAX(a, b)` of two values                       | `babies/erase-entries.ts:27`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `GREATEST(a, b)` in PostgreSQL alone. `CASE WHEN updated_at_ms > ? THEN updated_at_ms ELSE ? END` works on both. Mind that the value is then given twice.                                                                                          |
| A column named without its table in `DO UPDATE` | `feedings/breast-timers.ts:62` (`has_switched_side OR side <> excluded.side`)                                                                                                                                                                                                                                                                                                                                                                                                                                      | `breast_timers.has_switched_side OR breast_timers.side <> excluded.side`. Without the table PostgreSQL calls the column ambiguous. The longer form works on both.                                                                                  |
| A comparison stored in an integer               | `households/membership.ts:100` (`is_owner = NOT EXISTS (...)`), `feedings/breast-timers.ts:62`                                                                                                                                                                                                                                                                                                                                                                                                                     | Unchanged once the column is `boolean`                                                                                                                                                                                                             |
| A boolean and an integer in one `COALESCE`      | `stash/stash.ts:19`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `COALESCE(MIN(occurred_at_ms) <= ?, FALSE)`                                                                                                                                                                                                        |
| Booleans compared with or set to 0 and 1        | `auth/caregivers.ts:24`; `babies/babies.ts:29,70,108`; `babies/delete-baby.ts:30,38`; `babies/erase-entries.ts:33`; `diapers/diapers.ts:23,83,106,133`; `feedings/breast-timers.ts:59`; `feedings/feedings.ts:24,99,143,170`; `pumpings/pumpings.ts:73,93,104,121`; `stash/stash.ts:16,21`; `weigh-ins/weigh-ins.ts:26,116,139,167`; `households/ownership.ts:19,33,53,55`; `households/routes.ts:105`; `household-caregivers.ts:50,76,92`; in the helpers `testing/caregivers.ts:19`, `testing/schema-walk.ts:52` | `TRUE` and `FALSE`, which SQLite reads as 1 and 0                                                                                                                                                                                                  |
| Booleans bound as numbers                       | `diapers/diapers.ts:85`, `feedings/feeding-schedules.ts:60`, `feedings/feedings.ts:103`, `weigh-ins/weigh-ins.ts:118`                                                                                                                                                                                                                                                                                                                                                                                              | Bound as booleans. `node:sqlite` takes none, so its implementation turns them into 1 and 0.                                                                                                                                                        |
| Booleans read as `=== 1` or `=== 0`             | `babies/babies.ts:22`, `diapers/diapers.ts:35-37`, `feedings/breast-timers.ts:16`, `feedings/feeding-schedules.ts:14`, `feedings/feedings.ts:42-43`, `pumpings/pumpings.ts:22`, `stash/stash.ts:24`, `weigh-ins/weigh-ins.ts:67-69`                                                                                                                                                                                                                                                                                | A zod schema that takes `true`, `false`, 1 and 0, until slice 18 leaves only the booleans. Four columns may also be null: see [below the table](#a-boolean-that-is-null). A `=== 1` left behind would read every `true` as false without an error. |
| `SUM` of integers                               | `stash/stash.ts:15-17`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `SUM` of `integer` gives `bigint`, and PostgreSQL's usual Node driver returns that as text. See the next row.                                                                                                                                      |
| Times in milliseconds                           | Every `_ms` column, read by the zod schemas as `z.int()`                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `bigint`, because `integer` ends at 2,147,483,647. It must come back as a number: how depends on the layer.                                                                                                                                        |
| `ON CONFLICT ... DO UPDATE ... WHERE`           | `babies/babies.ts:63`, `diapers/diapers.ts:74`, `feedings/breast-timers.ts:60`, `feedings/feeding-schedules.ts:48`, `feedings/feedings.ts:84`, `feedings/fortified-recipes.ts:26`, `pumpings/pumping-timers.ts:52`, `pumpings/pumpings.ts:63`, `weigh-ins/weigh-ins.ts:107`                                                                                                                                                                                                                                        | The same                                                                                                                                                                                                                                           |
| `DELETE ... RETURNING` through `get`            | `auth/sign-up.ts:61-62`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | The same                                                                                                                                                                                                                                           |
| `UPDATE ... FROM` with `ROW_NUMBER()`           | `babies/erase-entries.ts:25-35`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | The same. `ROW_NUMBER()` is a `bigint`, which an assignment to the column takes.                                                                                                                                                                   |
| `SUM(...) FILTER (WHERE ...)`                   | `stash/stash.ts:17`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | The same                                                                                                                                                                                                                                           |
| Order of text and of nulls                      | Ids break ties in `babies/babies.ts:29`, `diapers/diapers.ts:134`, `feedings/breast-timers.ts:35`, `feedings/feeding-schedules.ts:26`, `feedings/feedings.ts:171`, `households/membership.ts:35`, `household-caregivers.ts:52`, `pumpings/pumping-timers.ts:30`, `pumpings/pumpings.ts:122`, `weigh-ins/weigh-ins.ts:168`                                                                                                                                                                                          | SQLite compares bytes and PostgreSQL the database's collation, so the id columns get `COLLATE "C"` in the PostgreSQL schema. Nulls come first in SQLite and last in PostgreSQL: none of these columns is null in the rows listed.                  |
| Rows with no `ORDER BY`                         | Only in tests: `households/isolation.test.ts:255`, `households/unfinished-writes.test.ts:160`, and others the slices meet                                                                                                                                                                                                                                                                                                                                                                                          | PostgreSQL may give them in another order after an update, so the test sorts them.                                                                                                                                                                 |

All paths in this table are below `server/src/`.

#### A boolean that is null

Null keeps the meaning it has today, column by column. Everywhere else the schema refuses it.

- **`is_from_freezer`** is null for every feeding that is not from a bottle (`feedings/feedings.ts:103`) and on a marker. It reads as `false`, and the shared schema then drops it from both.
- **`is_wet` and `is_dirty`** are null on a marker only. They read as `false`, and the shared schema then drops them.
- **`is_clothed`** is null when nobody said, and stays null (`weigh-ins/weigh-ins.ts:68`). On a marker the shared schema drops it.

### In the schema, `server/src/migrations.ts`

| What                                                                                       | Where                                                        | PostgreSQL form                                                                                                    |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `STRICT` on each of the 17 `CREATE TABLE` statements                                       | From line 10 to line 333                                     | Left out: PostgreSQL always checks types                                                                           |
| `INTEGER` for a time, and for `change_number`                                              | Every `_ms` column and every `change_number`                 | `bigint`. `change_number` too, because `since` in a catch-up read may be any whole number and is compared with it. |
| `INTEGER` for a volume, a duration, a weight, an offset or a count                         | The other number columns                                     | `integer`                                                                                                          |
| `INTEGER ... CHECK (... IN (0, 1))` for a boolean                                          | 77, 87, 109, 126, 131, 132, 154, 193, 229, 252, 288, 308-309 | `boolean`, with no such check, and `DEFAULT 0` becomes `DEFAULT FALSE`. 12 columns in the finished schema.         |
| `CASE is_deleted WHEN 0 THEN ... ELSE ... END`                                             | 90-98, 135-143, 164-172, 201-208, 257-262                    | `CASE WHEN is_deleted THEN ... ELSE ... END`                                                                       |
| `COALESCE(...) IS NULL` over columns of different types                                    | 95-96, 141, 169-170, 206, 260                                | `num_nonnulls(...) = 0`. PostgreSQL's `COALESCE` wants one type.                                                   |
| `is_owner = 1`, `is_deleted = 0` in an index, a check or a statement                       | 230, 236, 238, 309, 314, 319, 335, 337                       | `is_owner`, `NOT is_deleted`                                                                                       |
| A table rebuilt to change a column's rules                                                 | 246-273                                                      | Not needed: `ALTER TABLE ... ALTER COLUMN ... DROP NOT NULL`                                                       |
| Dates as `TEXT`                                                                            | `date_of_birth` 65 and 254, `due_date` 319                   | Stay `text`. A driver may turn a `date` into a time in the server's own zone.                                      |
| `PRAGMA user_version`, the count of migrations a database has had                          | 369, 373                                                     | The layer's migrations runner                                                                                      |
| `PRAGMA foreign_keys = OFF` and `ON` around the migrations, and `PRAGMA foreign_key_check` | 365, 377, 383                                                | Not needed: PostgreSQL enforces them throughout and changes the schema inside a transaction                        |
| `exec` of several statements at once                                                       | 371                                                          | Depends on the layer's runner                                                                                      |

### In the implementation, the backups and the docs, which go with SQLite

These get no PostgreSQL form. They stay as they are until slice 18 removes them.

- **`server/src/ports/sqlite-database.ts`:** `PRAGMA busy_timeout` (17), `PRAGMA foreign_keys` (18), `BEGIN IMMEDIATE`, `COMMIT`, `ROLLBACK` (28 to 37), the backup API (58).
- **`server/src/backups/check-database.ts`:** `PRAGMA user_version` (28), `PRAGMA integrity_check` (45), `PRAGMA foreign_key_check` (47), `sqlite_schema` (74, 83), `GLOB` (84), `pragma_table_info` (85).
- **`server/src/backups/count-sessions.ts:26`** (`sqlite_schema`), **`finish-copy.ts:40`** (`PRAGMA synchronous`, `VACUUM`), **`restore-backup.ts:109`** and **`:117`** (`PRAGMA journal_mode`, `VACUUM`).
- **`server/src/reason-of.ts:9`** looks for the code `ERR_SQLITE_ERROR`.
- **`docs/hosting.md:353-357`:** a script with `BEGIN IMMEDIATE`, `hex` and `randomblob`.

### In the tests

- **The schema is read from SQLite's own tables** in `testing/schema-walk.ts:14,59,62`, `testing/backups.ts:71,88,92,116`, `households/isolation.test.ts:244`, `households/unfinished-writes.test.ts:159`, `households/owner-migration.test.ts:57`, `babies/deleted-babies.test.ts:64,72-73`, `babies/marker-migration.test.ts:80`, `feedings/recipe-migration.test.ts:38,42`, `feedings/schedule-migration.test.ts:41`, `migrations.test.ts:123` and the tests of the backups. PostgreSQL has `information_schema` and `pg_catalog`.
- **The text of SQLite's errors is matched** (`/UNIQUE/`, `/CHECK/`, `/FOREIGN KEY/`) in `migrations.test.ts`, `babies/marker-migration.test.ts`, `weigh-ins/clothed-migration.test.ts` and three migration tests of `feedings/`. PostgreSQL gives a code instead: 23505, 23514, 23503. `health/health.test.ts:48` matches `/database is not open/`. No code outside the tests acts on the text of a database error.
- **`rowid`** is used only in `ports/sqlite-database.test.ts:68,183,236,237`.

### Looked for and not there

`INSERT OR IGNORE`, `INSERT OR REPLACE`, `datetime('now')`, `strftime`, `AUTOINCREMENT`, `json_extract` or any `json_` function, `WITHOUT ROWID`, `sqlite_master` (the code says `sqlite_schema`), and `randomblob` in code. Every time comes from the clock port and every id from the device or `randomUUID()`.

## Where the code relies on one writer at a time

**Today a synchronous call cannot be interrupted, so everything between two `await`s is one step.** 27 transactions say so in the code. The rest rely on it without saying so. As soon as a call to the database is awaited, another request can run in between.

**What the plan does everywhere:** the read and the write that depends on it go inside one transaction, on one client, which takes the app's advisory lock before its first statement. The lock is one that ends with the transaction, so changes become visible in the order they were made.

### Inside a transaction already

These stay one transaction. What changes is that every function called inside takes the transaction's own handle.

| Where (below `server/src/`)                                                                                                                                  | What must not be interrupted                                                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `babies/babies.ts:57-76`, `babies/delete-baby.ts:26-50`, `babies/erase-entries.ts:24-37`                                                                     | `change_number` is the highest plus one (`babies.ts:17`), the newest change wins, the owner is read before the baby and all its entries are erased   |
| `feedings/routes.ts:53` with `feedings/feedings.ts:70-107`; `feedings.ts:137-147`                                                                            | A deleted feeding stays deleted, the baby is in the household, the recipe is the one of that moment, `change_number` (`:19`), the newest change wins |
| `diapers/routes.ts:44` with `diapers/diapers.ts:64-88`; `diapers.ts:100-110`                                                                                 | As for feedings, `change_number` at `:18`                                                                                                            |
| `weigh-ins/routes.ts:44` with `weigh-ins/weigh-ins.ts:96-121`; `weigh-ins.ts:133-143`                                                                        | As for feedings, `change_number` at `:21`                                                                                                            |
| `pumpings/routes.ts:48` with `pumpings/pumpings.ts:58-78`; `pumpings.ts:90-108`                                                                              | `change_number` at `:17`, the newest change wins                                                                                                     |
| `feedings/breast-timers.ts:49-71` and `:96-118`; `pumpings/pumping-timers.ts:43-60` and `:73-95`                                                             | A stopped timer does not start again, and stopping writes one entry and deletes the timer                                                            |
| `feedings/feeding-schedules.ts:39-68`, `feedings/fortified-recipes.ts:22-34`                                                                                 | The baby is in the household, the newest change wins, and the answer is what is kept                                                                 |
| `households/ownership.ts:51-63`, `households/membership.ts:47-52` and `:62-70`, with `moveCaregiver` (`:88-105`) and `deleteHouseholdIfEmpty` (`:108-114`)   | One owner for each household, the last caregiver, an empty household is deleted                                                                      |
| `households/invitations.ts:19-31` and `:53-76`                                                                                                               | Only the owner invites, an invitation works once, the last caregiver confirms                                                                        |
| `auth/account.ts:8-15`                                                                                                                                       | The owner has handed over, and the last caregiver takes the household along                                                                          |
| `auth/sign-up.ts:59-71`                                                                                                                                      | A link works once, and an address has one caregiver                                                                                                  |
| `auth/sessions.ts:39-46`, `auth/password-reset.ts:52-62`, `auth/google-sign-in.ts:49-53` with `auth/google-accounts.ts:18-47` and `auth/caregivers.ts:16-28` | What was read before a slow hash or an answer from Google is read again                                                                              |
| `migrations.ts:367-375`                                                                                                                                      | Of two processes starting together one migrates. The layer's runner does this on PostgreSQL.                                                         |

### Safe today only because nothing waits

| Where (below `server/src/`)                                                                    | What happens in one step today                                                                                                                                       | What the plan does                                                                                                                                                                                                                                                                                                                                        |
| ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `auth/sessions.ts:65-76`, and every one of the 40 routes behind it                             | The caregiver and their household are read, and the handler uses them at once. The comment at `:53-56` says so.                                                      | A route that writes reads the caregiver again, by id, as the first statement of its transaction, and uses the household they are in now. No row answers 401, as today. **An action reserved to the owner is the exception:** see [below the table](#an-action-reserved-to-the-owner). A route that only reads answers as if it had come a moment earlier. |
| `households/routes.ts:39-43`                                                                   | The display units are written, then the household is read, with no transaction                                                                                       | One transaction for the caregiver, the write and the read                                                                                                                                                                                                                                                                                                 |
| `households/routes.ts:102-114`, called at `:31`, `:43`, `:63`, `:71` and `:89`                 | The household with its owner, and then its caregivers, are two reads that must agree. After a write they are read outside its transaction.                           | Both reads in one transaction, and after a write in that write's own                                                                                                                                                                                                                                                                                      |
| `auth/password-reset.ts:16-25`                                                                 | The caregiver is found, ended resets are deleted and the new one is written, with no transaction                                                                     | One transaction. The mail is sent after it.                                                                                                                                                                                                                                                                                                               |
| `auth/sign-up.ts:24-31`                                                                        | Ended sign-ups are deleted, the new one is written and the address is looked up, with no transaction                                                                 | One transaction. The mail is sent after it.                                                                                                                                                                                                                                                                                                               |
| `household-caregivers.ts:68-83`                                                                | The caregiver and the owner are read before the function that opens the transaction. This is a process of its own beside the server.                                 | Read inside the transaction                                                                                                                                                                                                                                                                                                                               |
| `household-caregivers.ts:47-64` (`list`)                                                       | The households with their owners, and then the caregivers of each, are several reads that should agree. The server, another process, may write between them already. | All the reads in one transaction                                                                                                                                                                                                                                                                                                                          |
| `feedings/feedings.ts:165-173`, `diapers/diapers.ts:128-136`, `weigh-ins/weigh-ins.ts:161-170` | The baby is looked up, then its entries are listed                                                                                                                   | Nothing: if the baby is deleted in between, the list is empty in place of a 404, and both are true answers                                                                                                                                                                                                                                                |
| `testing/caregivers.ts:16-24`                                                                  | A test's caregiver is made, moved and signed in by five statements                                                                                                   | One transaction, in slice 10                                                                                                                                                                                                                                                                                                                              |

- **Catching up relies on the order of commits.** `listFeedingChanges` and its three likes return what is above `since` (`feedings.ts:183`, `diapers.ts:146`, `pumpings.ts:134`, `weigh-ins.ts:180`, `babies.ts:82`). If number 7 could be seen before number 6, a device would skip 6. The advisory lock is held until the commit, so numbers appear in order. A write that takes a number outside the lock would break this.
- **Signing in reads before a slow hash** (`auth/routes.ts:52`) and checks again (`auth/sessions.ts:39`). That stays.
- **`countAttempt` stays synchronous,** and stays before the first `await` of its route.

### An action reserved to the owner

Inviting, removing a caregiver, handing over and deleting a baby act on the household that was read with the session, not on the one the caregiver is in now. Inside the transaction `requireOwner` checks, as today, that the caregiver still owns that household, and answers 403 if not, or if the caregiver is gone. Reading the household again first would let someone who has since moved to a household of their own pass the check for the wrong one. `households/ownership.test.ts:177-198` holds this for the first three.

### Traps for every slice

- **Inside a transaction, use only the handle it gives.** A call on the outer database runs on another client, outside the transaction. If it also takes the lock, it waits for itself and never ends. No transaction is opened inside another today, and none may be.
- **Answer after the commit.** `feedings/routes.ts:53` and its three likes pass the result of the transaction to `response.json`, which is right. Never call `response` inside the work.
- **Never wait for mail, Google or a password hash inside a transaction.** All others would wait with it.
- **A promise that is not awaited is a write that may be lost, and in a condition it is always true.** Issue [#124](https://github.com/kindyj/didsheeat/issues/124) asks for the lint rule that reports one. It should cover `server/` before slice 2.
- **A database error may quote a row.** PostgreSQL puts the values that broke a rule in the error's `detail`, and `log_error` prints the whole error. The error that leaves the PostgreSQL port must not carry them, nor a property named `status` (see `GOTCHAS.md`).

## The slices

**Each keeps every test passing, and each is safe to deploy by itself,** because a merge goes live unattended. Until slice 17 the live site runs on SQLite.

| Slice | What                                                                 | Step of the issue | Uses the standard's layer | Uses the owner's database and logins |
| ----- | -------------------------------------------------------------------- | ----------------- | ------------------------- | ------------------------------------ |
| 1     | The async interface beside the synchronous one, and the health route | 2                 | Yes, its interface        | No                                   |
| 2     | The signed-in check                                                  | 2                 | Yes, its interface        | No                                   |
| 3     | Pumpings and the frozen milk stash                                   | 2                 | Yes, its interface        | No                                   |
| 4     | Feedings, breast timers and the recipe                               | 2                 | Yes, its interface        | No                                   |
| 5     | Diapers, weigh-ins and feeding schedules                             | 2                 | Yes, its interface        | No                                   |
| 6     | Babies                                                               | 2                 | Yes, its interface        | No                                   |
| 7     | Households                                                           | 2                 | Yes, its interface        | No                                   |
| 8     | Sign-up, sign-in and password reset                                  | 2                 | Yes, its interface        | No                                   |
| 9     | Google sign-in and deleting an account                               | 2                 | Yes, its interface        | No                                   |
| 10    | The test helpers, and the end of the synchronous port                | 2                 | Yes, its interface        | No                                   |
| 11    | Statements both databases accept                                     | 3                 | Yes, its placeholders     | No                                   |
| 12    | PostgreSQL in CI behind the interface                                | 3                 | Yes, all of it            | No                                   |
| 13    | The schema for PostgreSQL                                            | 3                 | Yes, its runner           | No                                   |
| 14    | The whole suite on PostgreSQL                                        | 3                 | Yes, its test database    | No                                   |
| 15    | The setting that chooses the database                                | 3                 | Yes                       | **Yes**                              |
| 16    | The script that copies the data                                      | 4                 | Yes                       | No: made-up data only                |
| 17    | The copy of the live data and the switch, by the owner               | 4                 | Yes                       | **Yes**                              |
| 18    | SQLite, the file backup and their docs removed                       | 5                 | Yes                       | **Yes**, and the owner's word        |

The issue lets none of them start before both exist. The last two columns say what each uses, not when it may start.

### How the two interfaces live side by side

**While features are converted one at a time, both interfaces work on the one SQLite connection.** That connection has one transaction at a time, and an async transaction stays open across `await`s. A statement by another request would land inside it, and be undone with it.

- **So the async SQLite implementation runs one job at a time, in the order they came.** A job is a statement, a whole async transaction, or a whole piece of synchronous code that has not been converted.
- **Slice 2 makes the old handlers such jobs.** From then on no synchronous code of a request runs while an async transaction is open, so slice 3 can bring the first one.
- **A function used by a converted and an unconverted feature exists in both forms in between.** Each slice below names those it adds and those it removes.
- **The job queue goes with SQLite.** PostgreSQL has its clients and the advisory lock.

### Slice 1: The async interface

- **Files:** `server/src/ports/database.ts`, `ports/index.ts`, `ports/sqlite-database.ts` with its test, `health/routes.ts` with its test, `app.ts`, `index.ts`, `shutdown.ts` with its test, `testing/test-server.ts`, `testing/interruptible-database.ts`.
- **Change:** The layer's async interface joins the synchronous one in `Ports`. The SQLite implementation offers both on one connection and runs async work as jobs, one at a time. The start of a copy for a backup, up to the end of its first step, is a job too, so that a copy starts between transactions (`ports/sqlite-database.ts:55-62`). The health route awaits its `SELECT 1`. Closing the database is awaited at shutdown, after the jobs under way.
- **Tests:** A statement sent during an open transaction runs after it. A transaction that fails keeps nothing, and the next one works. Work that fails after an `await` is undone. Two transactions sent together do not mix. A copy for a backup, made while async transactions run, holds whole transactions only. One asked for during an open transaction starts after it. A call on the outer database inside a transaction ends in an error after a time limit, and does not wait for ever. A closed database still gives 500 from the health route.
- **Depends on:** The standard's layer. The shape of the async interface is the layer's.

### Slice 2: The signed-in check

- **Files:** `server/src/auth/sessions.ts` (`signedIn`, `endSession`), `auth/routes.ts`, `auth/sign-up.ts`, `auth/password-reset.ts`, `auth/google-sign-in.ts` where they call the database, and their tests.
- **Change:** `signedIn` runs an unconverted handler, with its read of the session, as one job. For a converted handler it awaits the read. The routes and the work after an answer that use the database without `signedIn` run each of their synchronous steps as a job. A function that reads the caregiver again by id inside a transaction is added for the slices after this one.
- **Tests:** For an unconverted route, a caregiver who is moved while the request waits its turn is seen as they are then. No session answers 401 as before. An unconverted write sent during an open async transaction runs after it, and stays when that one is undone. The tests that interrupt between the session read and the write (`auth/account.test.ts:78`, `households/ownership.test.ts:186,221`) still pass.
- **Depends on:** Slice 1. Issue #124 should be done for `server/` first.

### Slice 3: Pumpings and the stash

- **Files:** `server/src/pumpings/pumpings.ts`, `pumping-timers.ts`, `routes.ts`, `server/src/stash/stash.ts`, `routes.ts`, and the tests of both folders. 14 call sites.
- **Change:** All of them await. The four transactions in these files become async, and each of the four writing routes reads the caregiver again inside its transaction. No function here is shared with an unconverted feature, so this is the first feature.
- **Tests:** Everything there is. Two saves of different pumpings sent together get two numbers. A stop and a start of one timer sent together leave one pumping and no timer. A caregiver moved between the session read and the write writes only to the household they are in.
- **Depends on:** Slice 2.

### Slice 4: Feedings, breast timers and the recipe

- **Files:** `server/src/feedings/feedings.ts`, `breast-timers.ts`, `fortified-recipes.ts`, `routes.ts`, their tests, and `server/src/babies/babies.ts` for one shared function. 17 call sites, one of which waits for slice 6 (`breast-timers.ts:80`).
- **Change:** As in slice 3. They go together because stopping a timer saves a feeding, and saving a feeding reads the recipe. `checkBabyIsInHousehold` gets an async form beside the old one. `deleteFeedingsOfBaby` and `deleteBreastTimersOfBaby` stay synchronous for slice 6.
- **Tests:** As in slice 3, for feedings and breast timers. A feeding saved while its baby is being deleted is refused or erased with the baby, never left with its contents.
- **Depends on:** Slice 3.

### Slice 5: Diapers, weigh-ins and feeding schedules

- **Files:** `server/src/diapers/diapers.ts` and `routes.ts`, `server/src/weigh-ins/weigh-ins.ts` and `routes.ts`, `server/src/feedings/feeding-schedules.ts` and `routes.ts`, and their tests. 19 call sites, one of which waits for slice 6 (`feeding-schedules.ts:80`).
- **Change:** As in slice 3. `deleteDiapersOfBaby`, `deleteWeighInsOfBaby` and `deleteFeedingScheduleOfBaby` stay synchronous for slice 6.
- **Tests:** As in slice 4, for each of the three.
- **Depends on:** Slice 4, which adds the async `checkBabyIsInHousehold`.

### Slice 6: Babies

- **Files:** `server/src/babies/babies.ts`, `delete-baby.ts`, `erase-entries.ts`, `routes.ts`; the five `delete...OfBaby` functions in `feedings/`, `diapers/` and `weigh-ins/`; `server/src/households/ownership.ts` for one shared function; the tests. 9 call sites, and the two left by slices 4 and 5.
- **Change:** As in slice 3. Deleting a baby becomes one async transaction over all its tables, so the five functions change with it. The synchronous `checkBabyIsInHousehold` goes. `requireOwner` gets an async form beside the old one. Deleting a baby is reserved to the owner, so it does not read the household again: `requireOwner` checks, inside the transaction, that the caregiver still owns the household read with the session, and answers 403 if not. Saving a baby uses the household the caregiver is in now.
- **Tests:** Everything in `babies/`, and the case in `households/unfinished-writes.test.ts` for deleting a baby. A deletion and a hand-over sent together: the one that is no longer the owner is refused. A baby is not deleted, and the answer is 403, when its owner has moved to a household of their own between the session read and the write.
- **Depends on:** Slice 5.

### Slice 7: Households

- **Files:** `server/src/households/membership.ts`, `ownership.ts`, `invitations.ts`, `routes.ts`, `server/src/household-caregivers.ts` (`list`, `remove`, `make-owner`), and their tests. 21 call sites, and the 3 of the command.
- **Change:** As in slice 3. Inviting, removing and handing over are reserved to the owner, so they do not read the household again: `requireOwner` checks, inside the transaction, that the caregiver still owns the household read with the session, and answers 403 if not. The display units, leaving and accepting an invitation use the household the caregiver is in now. The household in an answer is read in the transaction of the write before it. The command reads the caregiver and the owner inside the transaction, and `list` makes all its reads in one. `deleteHouseholdIfEmpty` and `requireHandedOver` keep a synchronous form for slice 9, as does the command's `findCaregiver` for `delete-account`. `createHousehold` keeps one until slice 10, because the synchronous `createCaregiver` calls it. The synchronous `requireOwner` goes.
- **Tests:** Everything there is, with `households/ownership.test.ts:177-198` unchanged: 403 to an owner who owns another household by then. Sent together: two hand-overs, a removal and a leave, two acceptances of one invitation. After each, every household has one owner. The answer to a write never shows a household without its owner.
- **Depends on:** Slice 6. It touches household isolation, so it gets a second independent review.

### Slice 8: Sign-up, sign-in and password reset

- **Files:** `server/src/auth/sign-up.ts`, `password-reset.ts`, `sessions.ts`, `caregivers.ts`, `routes.ts`, and their tests. 19 call sites, with the two of slice 2 left out.
- **Change:** All of them await. The writes of `signUp` and `sendPasswordReset` go into one transaction each, before the mail. `findCredentials` keeps a synchronous form for slice 9, and `createCaregiver` and `startSession` keep theirs until slice 10, for slice 9 and the helper `addCaregiver`.
- **Tests:** Everything there is. A link confirmed twice at once makes one caregiver. A sign-in whose password changes meanwhile gets no session, as `auth/stale-reads.test.ts` shows now. A mail that fails leaves what it leaves today.
- **Depends on:** Slice 7. It touches `auth/`, so it gets a second independent review.

### Slice 9: Google sign-in and deleting an account

- **Files:** `server/src/auth/google-accounts.ts`, `google-sign-in.ts`, `account.ts`, `routes.ts`, `server/src/household-caregivers.ts` (`delete-account`), and their tests. 11 call sites.
- **Change:** As in slice 3. The synchronous forms of `deleteHouseholdIfEmpty`, `requireHandedOver`, `findCredentials` and the command's `findCaregiver` go. Those of `createHousehold`, `createCaregiver` and `startSession` stay until slice 10, because the helper `addCaregiver` calls them (`testing/caregivers.ts:16,24`, `auth/caregivers.ts:21`). The routes and the command then use only the async interface, and the last synchronous users are the migrations, the backups and the test helpers.
- **Tests:** Everything there is. Two sign-ins of one new Google account sent together make one caregiver. When an owner and the only other caregiver delete their accounts at the same moment, no household is left without its owner.
- **Depends on:** Slice 8. It touches `auth/` and account deletion, so it gets a second independent review.

### Slice 10: The end of the synchronous port

- **Files:** `server/src/testing/caregivers.ts`, `testing/schema-walk.ts`, `testing/interruptible-database.ts`, `testing/test-server.ts`; the test files that call `addCaregiver` (34) or read the database themselves; `server/src/ports/database.ts` and `ports/index.ts`; `server/src/households/membership.ts`, `auth/caregivers.ts` and `auth/sessions.ts` for the last synchronous forms; `migrations.ts` and `backups/` for the name of the type only.
- **Change:** `addCaregiver` and the helpers await, and so do their callers. The synchronous `createHousehold`, `createCaregiver` and `startSession` go with their last caller. The synchronous interface leaves `Ports` and becomes a type of the SQLite file alone, used by `migrations.ts`, `backups/` and `restore-backup.ts`, which slice 18 removes. They are not made async first. The jobs for unconverted handlers go.
- **Tests:** The same tests, with no assertion changed but for the `await`. A search finds no use of the synchronous type outside those files and their own tests and helpers. If the change is too long to review, it is cut by test folder, and the port goes last.
- **Depends on:** Slice 9. It touches `auth/`, so it gets a second independent review.

### Slice 11: Statements both databases accept

- **Files:** Every file in the table [In the features' statements](#in-the-features-statements), `server/src/ports/sqlite-database.ts`, the helpers `testing/caregivers.ts:19` and `testing/schema-walk.ts:52` (`is_owner` with 0 and 1), and the tests that write such statements.
- **Change:** The forms in that table: booleans as `TRUE`, `FALSE` and bound booleans, one zod schema that reads both forms and leaves null its meaning of today (`is_from_freezer`, `is_wet` and `is_dirty` read as `false`, `is_clothed` stays null), columns with their table's name, no `MAX` of two values, `COALESCE` of one type, and placeholders as the layer wants them. The SQLite implementation binds a boolean as 1 or 0. The schema does not change.
- **Tests:** The whole suite, still on SQLite. The new schema refuses 2 and `'1'`. Null is refused, but for the four columns that may hold it: a breast feeding and the markers of a feeding and a diaper are read as today, a null `is_clothed` stays null, and the marker of a weigh-in has none. An erased entry's `updated_at_ms` never goes back.
- **Depends on:** Slice 10.

### Slice 12: PostgreSQL in CI

- **Files:** `.github/workflows/ci.yml`, `server/package.json` and `package-lock.json`, the layer's files as they arrive, one test file for the port, `eslint.config.js` with `tooling/lint-rules.test.js`, `docs/hosting.md`.
- **Change:** A PostgreSQL 17 service, its image pinned by digest, in both jobs that run `npm test`: `checks` and `oldest-node`. The layer's PostgreSQL implementation sits behind the interface, used by tests only. Lint keeps its driver out of every file but the port. The file that opens it joins the condition "A change to the database waits for a recent backup" in `docs/hosting.md`.
- **Tests:** The tests of slice 1 that are not about SQLite run on both implementations. A transaction takes the lock first, and two on two clients do not mix. A `bigint` comes back as a number, and one too large for a number is refused. An error carries no value of a row. Without a test database the run fails.
- **Depends on:** Slice 11. A new package needs two independent reviews and its facts in the pull request, unless it comes with the standard. `scripts/deploy-package.sh` refuses a package with compiled files.

### Slice 13: The schema for PostgreSQL

- **Files:** A new file for the schema beside `server/src/migrations.ts`, its test, `docs/hosting.md` (the same condition).
- **Change:** The 16 tables, 22 indexes and every check, in the forms of the table [In the schema](#in-the-schema-serversrcmigrationsts), run by the layer's runner. The form of the list depends on the first question under [Not settled by the issue](#not-settled-by-the-issue).
- **Tests:** The same tables, columns, keys, references and indexes as the SQLite schema has, compared by a test that reads both. The tests of the checks in `migrations.test.ts` and of deletion by cascade pass on PostgreSQL. Two processes that start together run each entry once.
- **Depends on:** Slice 12, and the owner's answer to the first question under [Not settled by the issue](#not-settled-by-the-issue). It touches the schema, so it gets a second independent review.

### Slice 14: The whole suite on PostgreSQL

- **Files:** `server/src/testing/test-server.ts`, `testing/schema-walk.ts`, `households/isolation.test.ts`, `households/unfinished-writes.test.ts`, the tests listed under [In the tests](#in-the-tests-1), `.github/workflows/ci.yml`.
- **Change:** The suite runs on PostgreSQL in CI, and on SQLite as well while the live site uses it. Each test has a database of its own from the layer. The helpers read the schema from PostgreSQL's catalog. The tests of the SQLite file, of its migrations and of the backups go on running on SQLite only.
- **Tests:** The suite is the test. The isolation test still finds a table that is missing from `SEEDS`. The number of tests run on PostgreSQL is printed and compared, so that none is left out unseen. The time of the CI jobs, whose limit is 20 minutes, is in the pull request.
- **Depends on:** Slice 13, and an answer to the question about the PC that deploys. It touches household isolation, so it gets a second independent review.

### Slice 15: The setting that chooses the database

- **Files:** `server/src/settings.ts` with its test, `index.ts`, `household-caregivers.ts`, `health/routes.ts` and `backups/index.ts` as the backup question is answered, `scripts/deploy.sh` with its tests in `tooling/`, `.env.example`, `docs/hosting.md`.
- **Change:** The server opens PostgreSQL when its settings say so and the SQLite file otherwise. The connection is a secret: it is never logged, not even in an error. On PostgreSQL the server takes no copy of the SQLite file and does not call one a recent backup. The command for caregivers works on either.
- **Tests:** Without the new setting everything is as before. With it the real server starts on a test database, answers, and stops cleanly. A wrong setting or a database that does not answer stops the start with a message that names neither the login nor the password.
- **Depends on:** Slice 14, the owner's database and logins, and the answers about the backup and about the order of settings. It touches `scripts/deploy*`, so it gets a second independent review.

### Slice 16: The script that copies the data

- **Files:** A new command beside `server/src/restore-backup.ts`, its test, `docs/hosting.md`.
- **Change:** The command opens the SQLite file read-only and refuses one that has not had every migration. In one transaction it fills the 16 tables of the PostgreSQL database in the order of their references, turning 0 and 1 into booleans in the 12 boolean columns. A second run replaces what the first wrote, only when told to, as `--replace` does for a restore. Before it commits it compares the count of every table and every row, column by column, and commits only when all are equal. It prints counts and no contents. The exact commands and checks for slice 17 are written in `docs/hosting.md`.
- **Tests:** On made-up data with every table filled, markers of deleted entries, nulls in every column that takes one and the largest numbers: all rows are equal, and the source file is the same byte for byte. Run twice, it leaves the same. Cut off halfway, it leaves the target as it was. A row changed on purpose is reported and nothing is kept. The app then runs on the copy, and the next change gets the next `change_number`.
- **Depends on:** Slices 13 and 15. It reads personal data, so it gets a second independent review.

### Slice 17: The copy of the live data and the switch

- **Files:** None. These are the owner's steps, with the label `needs: josh`.
- **Change:** With the commands of slice 16: take a backup and check it, close the site, copy, compare, set the setting, open the site, and check. The issue holds the exact commands and what to see before and after each. The SQLite file stays where it is, untouched, until slice 18.
- **Tests:** Before: a recent backup, and the count of every table. After: the same counts, a sign-in, an entry saved and read on another device, the health answer, and the direct address still answers 403.
- **Depends on:** Slice 16 live, and the owner.

### Slice 18: SQLite removed

- **Files:** Removed: `server/src/ports/sqlite-database.ts`, `migrations.ts` as far as it is SQLite's, `server/src/backups/`, `restore-backup.ts`, `ports/azure-blob-storage.ts` and `ports/backup-storage.ts`, the copy command, their tests and helpers. Changed: `index.ts`, `settings.ts`, `shutdown.ts`, `reason-of.ts`, `eslint.config.js`, `scripts/`, `azure/backup-storage.json` and `tooling/` as [What else changes](#what-else-changes) says, and the docs.
- **Change:** PostgreSQL is the only database, and its setting is required. The boolean schema of slice 11 takes booleans only. CI runs the suite once.
- **Tests:** The whole suite on PostgreSQL. A search for `sqlite` finds only decisions and history. The server starts from the zip.
- **Depends on:** Slice 17, and the owner saying that the switch has held. It touches `azure/` and `scripts/deploy*`, so it gets a second independent review.

## The migrations

**`MIGRATIONS` has 12 entries** (`server/src/migrations.ts:341-354`). Every entry on `main` counts as run on the live database.

- **The issue's words:** "The schema is the app's numbered migrations list, with the first entries rewritten for PostgreSQL in place only if no live database has run them; otherwise new entries."
- **What they lead to:** a live database has run all 12, so none is rewritten in place, and the schema for PostgreSQL is made of new entries.
- **What stands in the way:** the 12 entries are SQLite's SQL, and PostgreSQL cannot run them. The PostgreSQL database starts empty and has run none. How the new entries relate to the 12 is the first question under [Not settled by the issue](#not-settled-by-the-issue).
- **An edit of the 12 would also stop the backups,** which accept a copy only when its schema is exactly what the migrations make (`server/src/backups/check-database.ts:41`).
- **A new migration for a feature, before the switch,** has to be made for both databases once slice 13 is in. Issue [#154](https://github.com/kindyj/didsheeat/issues/154) says that `migrations.ts`, with 387 of its 400 lines used, has no room for one.

## What else changes

### Backups and restoring

- **The code:** `server/src/backups/` with its command `server/src/restore-backup.ts`, `server/src/ports/azure-blob-storage.ts`, `backup-storage.ts`, `index.ts:41-49`, `shutdown.ts:51` and the helpers `testing/backups.ts`, `backed-up-server.ts`, `blob-storage.ts`, `blob-storage-for-server.ts`, `restore-command.ts`, `cut-off-at-move.ts` and `running-server.ts`. All work on a SQLite file and go in slice 18.
- **The health answer:** `is_backup_recent` in `shared/src/health.ts:8` and `server/src/health/routes.ts:18`. `scripts/check-backup.sh:12` matches the whole answer, so a field that is added or removed there makes it say `NO RECENT BACKUP`.
- **The condition for unattended deploys** in `docs/hosting.md:138` names `server/src/migrations.ts` and `server/src/ports/sqlite-database.ts` and runs that script. Slices 1, 10, 11 and 18 change one of these files, so their deploy waits for a recent backup. Slices 12, 13 and 15 add their files to the line. Once the file backup is gone, the condition has nothing to read.
- **The scripts and Azure:** `scripts/check-backup.sh`, `scripts/set-up-backups.sh`, `azure/backup-storage.json`, and `tooling/check-backup.test.js`, `set-up-backups.test.js`, `backup-storage.test.js` and `open-site-again.test.js`.
- **The docs:** "Backups" in `docs/hosting.md` (170 to 408), with downloading, proving and restoring, and `docs/decisions/0007-backups.md`.
- **The privacy text** says that deleted information can remain in backups for up to 30 days (`client/src/legal/privacy-text.ts:133`). It is checked against whatever backs up the new database, before the switch.

### Settings

- **`DATABASE_PATH`** goes: `server/src/settings.ts:31` and `:112`, `scripts/deploy.sh:175-176`, `scripts/deploy-package.sh:102`, `docs/hosting.md:47`.
- **`DATA_DIR` stays** while mail is written to files in it (`server/src/index.ts:36`). It is then no longer the default place of the database.
- **`SQLITE_JOURNAL`** is on the host and read by nothing (`docs/hosting.md:56`). It goes, and with it the need for issue [#21](https://github.com/kindyj/didsheeat/issues/21).
- **`BACKUP_CONTAINER_URL`** goes with the file backup.
- **New:** the connection of the app's own login, a secret, under the name the layer gives it. The owner sets it as `docs/hosting.md` says for a key, never on a command line.

### CI, packaging and the PC that deploys

- **CI:** the service of slice 12, in the two jobs that run `npm test`.
- **`scripts/deploy.sh` runs the four checks on the PC,** and "a missing test database fails the run", so from slice 14 that PC needs a PostgreSQL for tests.
- **`scripts/deploy-package.sh:102` starts the server from the zip** on a new SQLite file, on that PC and in CI. From slice 18 it needs an empty PostgreSQL database.

### The isolation test and the example

- **`server/src/households/isolation.test.ts`** keeps its 15 `SEEDS` and 40 `ROUTES`. What changes is how it finds the tables and columns (`:244`, `:249`), the order of the rows it compares (`:255`), and a statement of its own (`:50`).
- **`docs/examples/README.md:9`** names `server/src/migrations.ts`. The routes and queries it points to become async in slice 4. A row for the re-read of the caregiver inside a transaction is added then.

### Facts in the owner's files

These become untrue. They are named here and not changed: see [Not settled by the issue](#not-settled-by-the-issue).

| File                                  | Line                                                                                                                                                  | Untrue from    |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `CLAUDE.md`                           | 29: the write is re-read "inside `database.transaction`, which is synchronous and never waits"                                                        | Slice 3        |
| `CLAUDE.md`                           | 11: the server is on "Node's built-in SQLite (`node:sqlite`)"                                                                                         | Slice 17       |
| `CLAUDE.md`                           | 18: business logic never calls "SQLite directly"; 28: `MIGRATIONS` in `server/src/migrations.ts`, and "the server counts the ones a database has had" | Slice 13 or 18 |
| `docs/decisions/0001-architecture.md` | 7: "built-in SQLite"; 45: "`/home/data` SQLite (`SQLITE_JOURNAL=DELETE`)" and the backup                                                              | Slice 17       |
| `docs/decisions/0002-entries.md`      | 28: a `CHECK` "which SQLite cannot change without rebuilding the table"                                                                               | Slice 17       |
| `docs/decisions/0007-backups.md`      | All of "How it works"                                                                                                                                 | Slice 17       |
| `docs/decisions/0018-no-hold-list.md` | 15: a change to the schema "waits for a recent backup", asked with that check                                                                         | Slice 18       |

`GOTCHAS.md` (lines 16, 18, 27 and 28), `GLOSSARY.md:57` and `docs/hosting.md` (46, 47, 56, 62, 77, 138, 170 to 408, 414 and 416) are changed by the slices themselves.

## Not settled by the issue

Questions for the owner. No slice that depends on one starts before it is answered.

1. **How is the migrations list built for PostgreSQL?** The issue rules out rewriting the 12 entries in place, because a live database has run them, and PostgreSQL cannot run them as they are. Are the new entries a list of their own for PostgreSQL, or do they join the present list, and what then becomes of the first 12? Slice 13 waits on this.
2. **What backs up the PostgreSQL database, and who checks it?** The issue removes the backup of the file and names nothing in its place. From the switch on, what does `is_backup_recent` mean, what does a deploy that changes the schema wait for, how is a restore done, and for how many days are copies kept? Slices 15 and 18 wait on this.
3. **In which order are the setting and its code brought in?** Decision [`0018`](decisions/0018-no-hold-list.md) has the owner set a new setting before the code that reads it merges. If the setting that chooses the database is there first, the merge of slice 15 itself moves the site to a database that is still empty. Slice 15 waits on this.
4. **Where do the tests and the packaging find a PostgreSQL on the PC that deploys?** `scripts/deploy.sh` runs both there. Slices 14 and 18 wait on this.
5. **What are the new words in `CLAUDE.md` and the decisions?** They are the owner's files, and the issue does not give the text. Slice 3 is the first to make a line untrue.
