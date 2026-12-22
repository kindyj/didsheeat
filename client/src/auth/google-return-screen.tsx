import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { RefusedError } from '@/api';
import { useServices } from '@/services';
import { Page, Paragraph, problemWords, TextLink } from '@/ui';
import { finishTrip, TRIP_NOT_FINISHED } from './google-trip';

interface Failure {
  words: string;
  /** The address has an account here, which its password opens. */
  needs_password: boolean;
}

/** The page Google sends the browser back to. It signs in at once, or says why it cannot. */
export function GoogleReturnScreen() {
  const failure = useGoogleReturn();
  if (!failure) {
    return (
      <Page title="Signing in with Google">
        <Paragraph>One moment…</Paragraph>
      </Page>
    );
  }
  return (
    <Page title="You are not signed in yet">
      <Paragraph>{failure.words}</Paragraph>
      <TextLink href="/sign-in">
        {failure.needs_password ? 'Sign in with your password' : 'Back to signing in'}
      </TextLink>
      {failure.needs_password && <TextLink href="/forgot-password">Forgot your password?</TextLink>}
    </Page>
  );
}

function useGoogleReturn(): Failure | undefined {
  const { api, browser, session } = useServices();
  const router = useRouter();
  const [failure, setFailure] = useState<Failure>();
  const has_begun = useRef(false);

  useEffect(() => {
    // What Google sent works once, so it is taken once.
    if (has_begun.current) return;
    has_begun.current = true;

    async function signIn() {
      if (!browser) {
        setFailure({ words: TRIP_NOT_FINISHED, needs_password: false });
        return;
      }
      // Before anything else, so that neither the address nor the history keeps the code.
      const query = browser.takeQuery();
      router.setParams(Object.fromEntries([...query.keys()].map((name) => [name, undefined])));
      try {
        const { token } = await api.signInWithGoogle(await finishTrip(browser, query));
        await session.start(token);
        router.replace('/');
      } catch (error) {
        setFailure(readFailure(error));
      }
    }
    void signIn();
  }, [api, browser, router, session]);

  return failure;
}

function readFailure(error: unknown): Failure {
  const status = error instanceof RefusedError ? error.status : undefined;
  // A 404 is the server with signing in with Google switched off since the trip began.
  const words = status === 404 ? TRIP_NOT_FINISHED : problemWords(error);
  return { words, needs_password: status === 409 };
}
