import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Fragment, useCallback, useState, type ReactNode } from 'react';

import { Page, Paragraph, TextLink } from '@/ui';

/**
 * The token at the end of a mailed link, `#token=…`. A browser keeps what follows the `#` to
 * itself, so the token reaches the server only in the body of the request that uses it. The
 * screen keeps it, and the address and its history entry are left without it.
 */
function useLinkToken(): string | undefined {
  const { '#': fragment } = useLocalSearchParams<{ '#'?: string }>();
  const router = useRouter();
  const arriving_token = new URLSearchParams(fragment).get('token') || undefined;
  const [link_token, setLinkToken] = useState(arriving_token);
  if (arriving_token && arriving_token !== link_token) setLinkToken(arriving_token);

  useFocusEffect(
    useCallback(() => {
      if (fragment) router.setParams({ '#': undefined });
    }, [fragment, router]),
  );
  return link_token;
}

/**
 * Shows what `children` makes of the link's token, or that there is none. A second link opened in
 * the same tab starts afresh: what was done or warned about with the first is not carried over.
 */
export function MailedLink({ children }: { children: (link_token: string) => ReactNode }) {
  const link_token = useLinkToken();
  if (link_token) return <Fragment key={link_token}>{children(link_token)}</Fragment>;
  return (
    <Page title="This link is not complete">
      <Paragraph>Open it again from the message we sent you, or copy all of it.</Paragraph>
      <TextLink href="/">Did She Eat home</TextLink>
    </Page>
  );
}
