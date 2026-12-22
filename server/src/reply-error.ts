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

/** Reads a request's body, or answers 400 naming the first field that is wrong. */
export function parseBody<Schema extends z.ZodType>(
  schema: Schema,
  body: unknown,
): z.output<Schema> {
  return parseSent(schema, body);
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
  const [issue] = parsed.error.issues;
  throw new ReplyError(400, [issue?.path.join('.'), issue?.message].filter(Boolean).join(': '));
}
