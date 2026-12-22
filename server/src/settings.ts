import { posix } from 'node:path';

import { z } from 'zod';

const PORT_RULE = 'PORT must be a whole number, 0 to 65535';
const PUBLIC_URL_RULE = 'PUBLIC_URL must be an http or https address, such as https://example.com';
const VISITOR_HEADER_RULE = 'VISITOR_HEADER must be the name of one request header';

const settingsSchema = z.object({
  HOST: z.string().min(1).default('127.0.0.1'),
  // Checked as text first: Number('') is 0, which would listen on a random port.
  PORT: z
    .string()
    .regex(/^\d+$/, PORT_RULE)
    .transform(Number)
    .pipe(z.number().max(65535, PORT_RULE))
    .default(3000),
  /** The folder for everything the server writes. A relative path is from the repository root. */
  DATA_DIR: z.string().min(1).default('data'),
  DATABASE_PATH: z.string().min(1).optional(),
  /** Where people open the site. Links in mail start with it. */
  PUBLIC_URL: z
    .string()
    .regex(/^https?:\/\/[^\s?#]+$/, PUBLIC_URL_RULE)
    .transform((address) => address.replace(/\/$/, ''))
    .default('http://127.0.0.1:3000'),
  /** The header in which the proxy in front of the server names the visitor's address. */
  VISITOR_HEADER: z
    .string()
    .regex(/^[A-Za-z0-9-]+$/, VISITOR_HEADER_RULE)
    .optional(),
});

/** Reads the settings `.env.example` lists, and throws naming any that is not usable. */
export function parseSettings(environment: Record<string, string | undefined>) {
  const parsed = settingsSchema.safeParse(environment);
  if (!parsed.success) throw new Error(`Settings: ${z.prettifyError(parsed.error)}`);
  const { HOST, PORT, DATA_DIR, DATABASE_PATH, PUBLIC_URL, VISITOR_HEADER } = parsed.data;
  return {
    host: HOST,
    port: PORT,
    data_dir: DATA_DIR,
    database_path: DATABASE_PATH ?? posix.join(DATA_DIR, 'didsheeat.db'),
    public_url: PUBLIC_URL,
    visitor_header: VISITOR_HEADER,
  };
}
