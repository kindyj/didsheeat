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

Feedings have no screens yet. For the client, copy the health slice:

| Step                                                 | File                                  |
| ---------------------------------------------------- | ------------------------------------- |
| The client's call, which parses the reply            | `client/src/api/request.ts`           |
| The screen                                           | `client/src/health/health-screen.tsx` |
| The address of the screen, which holds no other code | `client/src/app/index.tsx`            |
