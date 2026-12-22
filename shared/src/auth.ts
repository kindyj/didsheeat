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

/** What `POST /api/sign-in` answers. The token goes in `Authorization: Bearer <token>`. */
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
export type NewPasswordRequest = z.infer<typeof newPasswordRequestSchema>;
export type SessionReply = z.infer<typeof sessionReplySchema>;
