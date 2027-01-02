import { posix } from 'node:path';

import { z } from 'zod';

const PORT_RULE = 'PORT must be a whole number, 0 to 65535';
const PUBLIC_URL_RULE = 'PUBLIC_URL must be an http or https address, such as https://example.com';
const VISITOR_HEADER_RULE = 'VISITOR_HEADER must be the name of one request header';
const RESEND_API_KEY_RULE = 'RESEND_API_KEY must be a Resend key, which starts with re_';
const MAIL_FROM_RULE =
  'MAIL_FROM must be an email address, alone or as Name <address>, such as Did She Eat <no-reply@example.com>';
const GOOGLE_CLIENT_ID_RULE =
  'GOOGLE_CLIENT_ID must be a Google client id, which ends with .apps.googleusercontent.com';
const GOOGLE_CLIENT_SECRET_RULE =
  'GOOGLE_CLIENT_SECRET must be a Google client secret: 20 or more letters, digits, - and _';
const GOOGLE_PAIR_RULE = 'GOOGLE_CLIENT_SECRET must be set before GOOGLE_CLIENT_ID is';
const ORIGIN_SECRET_RULE =
  'ORIGIN_SECRET must be 32 or more letters, digits, - and _, or two such values with only a comma between them';
const ORIGIN_CHECK_RULE = 'ORIGIN_CHECK must be report, or not be set';
const ORIGIN_PAIR_RULE =
  'ORIGIN_CHECK must not be set without ORIGIN_SECRET: set or remove both in one change';

const BACKUP_CONTAINER_URL_RULE =
  'BACKUP_CONTAINER_URL must be https://<account>.blob.core.windows.net/<container>, with no slash at the end';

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
  /** The folder with the built website. A relative path is from the repository root. */
  WEB_DIR: z.string().min(1).default('client/dist'),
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
  /** Secret. With it mail is sent through Resend; without it mail is written to files. */
  RESEND_API_KEY: z
    .string()
    .regex(/^re_\w+$/, RESEND_API_KEY_RULE)
    .optional(),
  /** Who mail is from. Its domain must be verified at Resend. */
  MAIL_FROM: z
    .string()
    .regex(
      /^(?:[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+|[^<>\r\n]+ <[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+>)$/,
      MAIL_FROM_RULE,
    )
    .default('Did She Eat <no-reply@mail.didsheeat.com>'),
  /** The website's client id at Google, a public value. With it people can sign in with Google. */
  GOOGLE_CLIENT_ID: z
    .string()
    .regex(/^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/, GOOGLE_CLIENT_ID_RULE)
    .optional(),
  /** Secret. Belongs to that client id. Google documents no form for it, so only its letters count. */
  GOOGLE_CLIENT_SECRET: z
    .string()
    .regex(/^[\w-]{20,}$/, GOOGLE_CLIENT_SECRET_RULE)
    .optional(),
  /** The Azure Blob Storage container that backups are kept in. Without it none are taken. */
  BACKUP_CONTAINER_URL: z
    .string()
    .regex(
      /^https:\/\/[a-z0-9]{3,24}\.blob\.core\.windows\.net\/[a-z0-9](?:-?[a-z0-9]){2,62}$/,
      BACKUP_CONTAINER_URL_RULE,
    )
    .optional(),
  /** Secret. What Cloudflare adds to each request. With it a request without it is refused. */
  ORIGIN_SECRET: z
    .string()
    // Nothing that Azure changes in a setting, such as $, and no comma, which parts two values.
    .regex(/^[\w-]{32,}(?:,[\w-]{32,})?$/, ORIGIN_SECRET_RULE)
    .optional(),
  /** `report` counts the requests that would be refused, and refuses none. */
  ORIGIN_CHECK: z.literal('report', ORIGIN_CHECK_RULE).optional(),
  /** Azure sets these two itself once the web app has a managed identity. The header is a secret. */
  IDENTITY_ENDPOINT: z.string().optional(),
  IDENTITY_HEADER: z.string().optional(),
});

/** Reads the settings `.env.example` lists, and throws naming any that is not usable. */
export function parseSettings(environment: Record<string, string | undefined>) {
  const parsed = settingsSchema
    .refine(
      ({ GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET }) => !GOOGLE_CLIENT_ID || GOOGLE_CLIENT_SECRET,
      {
        error: GOOGLE_PAIR_RULE,
      },
    )
    .refine(({ ORIGIN_CHECK, ORIGIN_SECRET }) => !ORIGIN_CHECK || ORIGIN_SECRET, {
      error: ORIGIN_PAIR_RULE,
    })
    .safeParse(environment);
  if (!parsed.success) throw new Error(`Settings: ${z.prettifyError(parsed.error)}`);
  const {
    HOST,
    PORT,
    DATA_DIR,
    DATABASE_PATH,
    WEB_DIR,
    PUBLIC_URL,
    VISITOR_HEADER,
    RESEND_API_KEY,
    MAIL_FROM,
    GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET,
    BACKUP_CONTAINER_URL,
    ORIGIN_SECRET,
    ORIGIN_CHECK,
    IDENTITY_ENDPOINT,
    IDENTITY_HEADER,
  } = parsed.data;
  return {
    host: HOST,
    port: PORT,
    data_dir: DATA_DIR,
    database_path: DATABASE_PATH ?? posix.join(DATA_DIR, 'didsheeat.db'),
    web_dir: WEB_DIR,
    public_url: PUBLIC_URL,
    visitor_header: VISITOR_HEADER,
    resend_api_key: RESEND_API_KEY,
    mail_from: MAIL_FROM,
    google:
      GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET
        ? { client_id: GOOGLE_CLIENT_ID, client_secret: GOOGLE_CLIENT_SECRET }
        : undefined,
    origin_check: ORIGIN_SECRET
      ? { secrets: ORIGIN_SECRET.split(','), is_report_only: ORIGIN_CHECK === 'report' }
      : undefined,
    backup_container:
      BACKUP_CONTAINER_URL === undefined
        ? undefined
        : {
            container_url: BACKUP_CONTAINER_URL,
            identity_endpoint: IDENTITY_ENDPOINT,
            identity_header: IDENTITY_HEADER,
          },
  };
}
