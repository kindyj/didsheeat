import { useLocalSearchParams } from 'expo-router';

import { Page, Paragraph, TextLink } from '@/ui';

/**
 * The token at the end of a mailed link, `#token=…`. A browser keeps what follows the `#` to
 * itself, so the token reaches the server only in the body of the request that uses it.
 */
export function useLinkToken(): string | undefined {
  const { '#': fragment } = useLocalSearchParams<{ '#'?: string }>();
  return new URLSearchParams(fragment).get('token') || undefined;
}

export function IncompleteLink() {
  return (
    <Page title="This link is not complete">
      <Paragraph>Open it again from the message we sent you, or copy all of it.</Paragraph>
      <TextLink href="/">Did She Eat home</TextLink>
    </Page>
  );
}
