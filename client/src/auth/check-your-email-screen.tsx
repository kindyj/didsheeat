import { Page, Paragraph, TextLink } from '@/ui';

/** Says the same whoever has the address, as the server does. */
export function CheckYourEmailScreen() {
  return (
    <Page title="Check your email">
      <Paragraph>
        If the address is right, a message from us arrives within a few minutes. Open the link in it
        to go on. If nothing comes, look in your spam folder, or ask again and check the address.
      </Paragraph>
      <TextLink href="/sign-in">Sign in</TextLink>
    </Page>
  );
}
