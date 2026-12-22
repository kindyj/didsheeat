# Examples

The health slice is the shape to copy until a real feature replaces it. It is one path from the database to the screen:

| Step                                                 | File                                  |
| ---------------------------------------------------- | ------------------------------------- |
| The reply's schema and type, imported by both sides  | `shared/src/health.ts`                |
| The route, which takes its ports as arguments        | `server/src/health/routes.ts`         |
| Its test, over HTTP with a fixed clock               | `server/src/health/health.test.ts`    |
| Where the route joins the app                        | `server/src/app.ts`                   |
| The client's call, which parses the reply            | `client/src/api/request.ts`           |
| The screen                                           | `client/src/health/health-screen.tsx` |
| The address of the screen, which holds no other code | `client/src/app/index.tsx`            |
