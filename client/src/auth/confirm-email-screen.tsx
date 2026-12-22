import { useState } from 'react';

import { useServices } from '@/services';
import { Form, Page, Paragraph, TextLink } from '@/ui';
import { MailedLink } from './mailed-link';

export function ConfirmEmailScreen() {
  return <MailedLink>{(link_token) => <ConfirmEmail link_token={link_token} />}</MailedLink>;
}

/** Waits for a press, so that a mail program that opens links to check them does not use this one. */
function ConfirmEmail({ link_token }: { link_token: string }) {
  const { api } = useServices();
  const [is_confirmed, setIsConfirmed] = useState(false);

  if (is_confirmed) {
    return (
      <Page title="Your address is confirmed">
        <Paragraph>Your account is ready.</Paragraph>
        <TextLink href="/sign-in">Sign in</TextLink>
      </Page>
    );
  }
  return (
    <Page title="Confirm your email address">
      <Paragraph>This finishes creating your account. If you did not sign up, close it.</Paragraph>
      <Form
        submit_label="Confirm my address"
        onSubmit={async () => {
          await api.confirmSignUp(link_token);
          setIsConfirmed(true);
        }}
      />
    </Page>
  );
}
