import { z } from 'zod';

/** An email address as it is stored and compared: trimmed and lower-cased. */
export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());

const NEW_PASSWORD_MIN = 10;
const PASSWORD_MAX = 200;

/** A password being chosen. One being checked may be shorter, and is then simply wrong. */
export const newPasswordSchema = z.string().min(NEW_PASSWORD_MIN).max(PASSWORD_MAX);

/** The secret at the end of a mailed link. */
const linkTokenSchema = z.string().min(1).max(100);

/** `POST /api/sign-up` */
export const signUpRequestSchema = z.object({ email: emailSchema, password: newPasswordSchema });

/** `POST /api/sign-up/confirm` */
export const confirmSignUpRequestSchema = z.object({ token: linkTokenSchema });

/** `POST /api/sign-in` */
export const credentialsSchema = z.object({
  email: emailSchema,
  password: z.string().max(PASSWORD_MAX),
});

/**
 * A secret the website makes for one trip to Google and keeps until the browser is back. The shape
 * is the one PKCE gives a verifier: https://www.rfc-editor.org/rfc/rfc7636#section-4.1
 */
const singleUseSecretSchema = z.string().regex(/^[A-Za-z0-9._~-]{43,128}$/);

/** `GET /api/sign-in/google` */
export const googleSetupSchema = z.object({
  /** The website's client id at Google, a public value, or null while this is switched off. */
  client_id: z.string().nullable(),
});

/** `POST /api/sign-in/google` */
export const googleSignInRequestSchema = z.object({
  /** What Google put in the address when it sent the browser back. It works once. */
  code: z.string().regex(/^[\x21-\x7e]{1,512}$/),
  /** The secret whose SHA-256 went to Google as `code_challenge`. */
  code_verifier: singleUseSecretSchema,
  /** The `nonce` that went to Google. */
  nonce: singleUseSecretSchema,
});

/**
 * The website's page that Google sends the browser back to. The website names it to Google as
 * `redirect_uri`, the server names it again with the code, and Google refuses any difference.
 */
export const GOOGLE_RETURN_PATH = '/google-sign-in';

/** What `POST /api/sign-in` and `POST /api/sign-in/google` answer. The token goes in `Authorization: Bearer <token>`. */
export const sessionReplySchema = z.object({
  token: z.string(),
  expires_at_ms: z.int(),
});

/** `POST /api/password-reset` */
export const passwordResetRequestSchema = z.object({ email: emailSchema });

/** `POST /api/password-reset/confirm` */
export const newPasswordRequestSchema = z.object({
  token: linkTokenSchema,
  password: newPasswordSchema,
});

export type SignUpRequest = z.infer<typeof signUpRequestSchema>;
export type Credentials = z.infer<typeof credentialsSchema>;
export type GoogleSetup = z.infer<typeof googleSetupSchema>;
export type GoogleSignInRequest = z.infer<typeof googleSignInRequestSchema>;
export type NewPasswordRequest = z.infer<typeof newPasswordRequestSchema>;
export type SessionReply = z.infer<typeof sessionReplySchema>;
