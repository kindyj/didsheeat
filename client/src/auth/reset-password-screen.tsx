import { useState } from 'react';

import { useServices } from '@/services';
import { Form, Page, Paragraph, TextLink } from '@/ui';
import { IncompleteLink, useLinkToken } from './mailed-link';

export function ResetPasswordScreen() {
  const { api, session } = useServices();
  const link_token = useLinkToken();
  const [is_changed, setIsChanged] = useState(false);

  if (is_changed) {
    return (
      <Page title="Your password is changed">
        <Paragraph>You are signed out on every device. Sign in with the new password.</Paragraph>
        <TextLink href="/sign-in">Sign in</TextLink>
      </Page>
    );
  }
  if (!link_token) return <IncompleteLink />;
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
          await api.resetPassword({ token: link_token, password });
          setIsChanged(true);
          // The server has just ended every session of this caregiver, so this one is over too.
          await session.end();
        }}
      />
    </Page>
  );
}
