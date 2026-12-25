import {
  confirmSignUpRequestSchema,
  credentialsSchema,
  googleSignInRequestSchema,
  newPasswordRequestSchema,
  passwordResetRequestSchema,
  signUpRequestSchema,
  type GoogleSetup,
  type SessionReply,
} from '@didsheeat/shared';
import { Router } from 'express';

import type { AfterAnswer } from '../after-answer.ts';
import type { Ports } from '../ports/index.ts';
import { parseBody, ReplyError } from '../reply-error.ts';
import { deleteAccount } from './account.ts';
import type { CountAttempt } from './attempts.ts';
import { findCredentials } from './caregivers.ts';
import { googleSignIn } from './google-sign-in.ts';
import { resetPassword, sendPasswordReset } from './password-reset.ts';
import { isPasswordCorrect } from './passwords.ts';
import { endSession, signedIn, startSessionIfUnchanged } from './sessions.ts';
import { confirmSignUp, signUp } from './sign-up.ts';

interface AuthOptions extends Ports {
  public_url: string;
  countAttempt: CountAttempt;
  log_error: (error: unknown) => void;
  after_answer: AfterAnswer;
}

export function authRoutes(options: AuthOptions): Router {
  const { database, clock, google, countAttempt, after_answer } = options;
  const router = Router();

  router.post('/sign-up', async (request, response) => {
    const sign_up = parseBody(signUpRequestSchema, request.body);
    countAttempt('sign_up', request);
    await signUp(options, sign_up);
    response.status(204).end();
  });

  router.post('/sign-up/confirm', (request, response) => {
    const { token } = parseBody(confirmSignUpRequestSchema, request.body);
    confirmSignUp(database, token, clock.now().getTime());
    response.status(204).end();
  });

  router.post('/sign-in', async (request, response) => {
    const { email, password } = parseBody(credentialsSchema, request.body);
    countAttempt('sign_in', request);
    const found = findCredentials(database, email);
    const is_correct = await isPasswordCorrect(password, found?.password_hash);
    const session =
      found &&
      is_correct &&
      startSessionIfUnchanged(database, {
        caregiver_id: found.id,
        password_hash: found.password_hash,
        now_ms: clock.now().getTime(),
      });
    if (!session) {
      throw new ReplyError(
        401,
        'No account has that email and password. If you just signed up, open the link we sent you first.',
      );
    }
    const reply: SessionReply = session;
    response.json(reply);
  });

  // Open to everybody, since the button is on the screens for signing in.
  router.get('/sign-in/google', (_request, response) => {
    const reply: GoogleSetup = { client_id: google?.client_id ?? null };
    response.json(reply);
  });

  if (google) {
    const signIn = googleSignIn({ ...options, google });
    router.post('/sign-in/google', async (request, response) => {
      const sent = parseBody(googleSignInRequestSchema, request.body);
      countAttempt('sign_in', request);
      response.json(await signIn(sent));
    });
  }

  router.post(
    '/sign-out',
    signedIn(options, (_caregiver, request, response) => {
      endSession(database, request);
      response.status(204).end();
    }),
  );

  router.post('/password-reset', (request, response) => {
    const { email } = parseBody(passwordResetRequestSchema, request.body);
    countAttempt('password_reset', request);
    response.status(204).end();
    // Only after the answer, which must be the same, and as quick, whoever has the address.
    after_answer.run(sendPasswordReset(options, email));
  });

  router.post('/password-reset/confirm', async (request, response) => {
    const { token, password } = parseBody(newPasswordRequestSchema, request.body);
    countAttempt('password_reset', request);
    await resetPassword(options, token, password);
    response.status(204).end();
  });

  router.delete(
    '/account',
    signedIn(options, (caregiver, _request, response) => {
      deleteAccount(database, caregiver);
      response.status(204).end();
    }),
  );

  return router;
}
