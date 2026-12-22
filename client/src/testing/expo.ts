/** Stands in for `expo` under tsconfig.test.json, whose own index only runs inside an app. */
export const uuid = { v4: () => crypto.randomUUID() };
