import { useState } from 'react';

import { useServices } from '@/services';
import { Form, Page, Paragraph, TextLink } from '@/ui';
import { MailedLink } from './mailed-link';
import { signOut } from './sign-out';

export function ResetPasswordScreen() {
  return <MailedLink>{(link_token) => <ResetPassword link_token={link_token} />}</MailedLink>;
}

function ResetPassword({ link_token }: { link_token: string }) {
  const services = useServices();
  const [is_changed, setIsChanged] = useState(false);

  if (is_changed) {
    return (
      <Page title="Your password is changed">
        <Paragraph>You are signed out on every device. Sign in with the new password.</Paragraph>
        <TextLink href="/sign-in">Sign in</TextLink>
      </Page>
    );
  }
  return (
    <Page title="Choose a new password">
      <Form
        fields={[
          {
            name: 'password',
            label: 'New password (at least 10 characters)',
            kind: 'new_password',
          },
        ]}
        submit_label="Change my password"
        onSubmit={async ({ password }) => {
          await services.api.resetPassword({ token: link_token, password });
          setIsChanged(true);
          // The link may be another caregiver's than the one signed in here, whose session the
          // server has not ended.
          await signOut(services);
        }}
      />
    </Page>
  );
}
