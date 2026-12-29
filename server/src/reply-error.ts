import type { z } from 'zod';

/** Thrown by a route to answer with a status and a message the visitor may read. */
export class ReplyError extends Error {
  readonly status: number;
  readonly retry_after_secs: number | undefined;

  constructor(status: number, message: string, retry_after_secs?: number) {
    super(message);
    this.status = status;
    this.retry_after_secs = retry_after_secs;
  }
}

/**
 * A write names every field, so one that was not sent means the sender is older than the server. An
 * app left open runs none of the newer build's code, so these words are what tells its caregiver.
 */
const OUT_OF_DATE =
  'Nothing was saved, because this version is out of date. Load the page again, or update the app, then try again.';

/**
 * Reads a request's body, or answers 400: with what to do when a field was not sent, and otherwise
 * naming the first field that is wrong.
 */
export function parseBody<Schema extends z.ZodType>(
  schema: Schema,
  body: unknown,
): z.output<Schema> {
  const parsed = schema.safeParse(body);
  if (parsed.success) return parsed.data;
  const is_older_sender = parsed.error.issues.some(
    // A `custom` issue is a rule of ours, whose words are already for the caregiver.
    ({ code, path }) => code !== 'custom' && isLeftOut(body, path),
  );
  throw new ReplyError(400, is_older_sender ? OUT_OF_DATE : firstIssueWords(parsed.error));
}

/** Whether the object that should hold the field at this path was sent without it. */
function isLeftOut(sent: unknown, path: PropertyKey[]): boolean {
  const name = path.at(-1);
  if (name === undefined) return false;
  let holder = sent;
  for (const step of path.slice(0, -1)) {
    if (typeof holder !== 'object' || holder === null) return false;
    holder = Reflect.get(holder, step);
  }
  return typeof holder === 'object' && holder !== null && !Object.hasOwn(holder, name);
}

/** Reads the parameters in a request's path, or in its query, in the same way. */
export function parseAddress<Schema extends z.ZodType>(
  schema: Schema,
  parameters: unknown,
): z.output<Schema> {
  return parseSent(schema, parameters);
}

function parseSent<Schema extends z.ZodType>(schema: Schema, sent: unknown): z.output<Schema> {
  const parsed = schema.safeParse(sent);
  if (parsed.success) return parsed.data;
  throw new ReplyError(400, firstIssueWords(parsed.error));
}

function firstIssueWords({ issues: [issue] }: z.ZodError): string {
  return [issue?.path.join('.'), issue?.message].filter(Boolean).join(': ');
}
