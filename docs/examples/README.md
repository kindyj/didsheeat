# Examples

The feedings slice is the shape to copy for a new kind of entry. The reasons behind it are in [`0002-entries.md`](../decisions/0002-entries.md).

| Step                                                           | File                                              |
| -------------------------------------------------------------- | ------------------------------------------------- |
| The fields every entry has, and the queries of its routes      | `shared/src/entries.ts`                           |
| The schemas and types of this kind, imported by both sides     | `shared/src/feedings.ts`                          |
| The table, added to the end of `MIGRATIONS`                    | `server/src/migrations.ts`                        |
| The queries, each filtered by household                        | `server/src/feedings/feedings.ts`                 |
| The routes, which take their ports as arguments                | `server/src/feedings/routes.ts`                   |
| Its tests, over HTTP with a clock that stands still            | `server/src/feedings/feedings.test.ts`            |
| The test that a deleted entry holds nothing                    | `server/src/feedings/deleted-feedings.test.ts`    |
| The test that a device can catch up                            | `server/src/feedings/feeding-changes.test.ts`     |
| A row in `SEEDS` for each table and in `ROUTES` for each route | `server/src/households/isolation.test.ts`         |
| A case for each request that makes several writes              | `server/src/households/unfinished-writes.test.ts` |
| Where the routes join the app                                  | `server/src/app.ts`                               |

For the client:

| Step                                                                | File                                      |
| ------------------------------------------------------------------- | ----------------------------------------- |
| The calls, which parse the replies                                  | `client/src/api/entry-calls.ts`           |
| What every kind shares: saving, editing, deleting, timers, a row    | `client/src/entries/`                     |
| What is worked out, given the time as an argument                   | `client/src/feedings/feeding-words.ts`    |
| The form, which keeps what was typed when a save fails              | `client/src/feedings/bottle-form.tsx`     |
| Sending it, under an id made once                                   | `client/src/feedings/use-feeding-save.ts` |
| A button that logs an entry with no form                            | `client/src/diapers/log-diaper.tsx`       |
| Its place among the day's entries                                   | `client/src/timeline/day-entries.tsx`     |
| A screen that reads again while it is looked at                     | `client/src/timeline/day-screen.tsx`      |
| Its tests, against a server in memory and a clock that stands still | `client/src/timeline/day-screen.test.ts`  |
| The address of the screen, which holds no other code                | `client/src/app/day.tsx`                  |
| Naming a screen that needs a caregiver, or it is open to everybody  | `client/src/app/_layout.tsx`              |

Every colour comes from `useTheme` in `client/src/theme/`. The app is dark until the caregiver chooses light in Settings, whatever the device is set to.
