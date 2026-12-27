import { useRouter } from 'expo-router';
import { useState } from 'react';

import { RefusedError } from '@/api';
import { MailedLink, SignInForm } from '@/auth';
import { useServices, useSessionStatus } from '@/services';
import { Form, Page, Paragraph, TextLink } from '@/ui';

export function AcceptInvitationScreen() {
  return <MailedLink>{(link_token) => <AcceptInvitation link_token={link_token} />}</MailedLink>;
}

function AcceptInvitation({ link_token }: { link_token: string }) {
  const is_signed_in = useSessionStatus() === 'signed_in';
  const [deletion_warning, setDeletionWarning] = useState<string>();

  if (!is_signed_in) {
    return (
      <Page title="Sign in to join the household">
        <Paragraph>
          Use the email address the invitation was sent to. If you have no account yet, create one
          with that address, then open the link in the invitation again.
        </Paragraph>
        <SignInForm />
        <TextLink href="/sign-up">Create an account</TextLink>
      </Page>
    );
  }
  if (deletion_warning) {
    return <ConfirmDeletion link_token={link_token} warning={deletion_warning} />;
  }
  return <JoinHousehold link_token={link_token} onWarning={setDeletionWarning} />;
}

interface JoinHouseholdProps {
  link_token: string;
  /** Given the server's words when joining would delete the household the caregiver is in. */
  onWarning: (warning: string) => void;
}

function JoinHousehold({ link_token, onWarning }: JoinHouseholdProps) {
  const { api, shown_household } = useServices();
  const router = useRouter();
  return (
    <Page title="Join the household">
      <Paragraph>You will see and add to everything recorded in it.</Paragraph>
      <Form
        submit_label="Join"
        onSubmit={async () => {
          try {
            await api.acceptInvitation({
              token: link_token,
              is_household_deletion_confirmed: false,
            });
          } catch (error) {
            if (!(error instanceof RefusedError) || error.status !== 409) throw error;
            onWarning(error.message);
            return;
          }
          shown_household.hasChanged();
          router.replace('/');
        }}
      />
      <TextLink href="/">Not now</TextLink>
    </Page>
  );
}

function ConfirmDeletion({ link_token, warning }: { link_token: string; warning: string }) {
  const { api, shown_household } = useServices();
  const router = useRouter();
  return (
    <Page title="Delete your current household?">
      <Paragraph>{warning}</Paragraph>
      <Form
        submit_label="Delete it and join"
        tone="danger"
        onSubmit={async () => {
          await api.acceptInvitation({ token: link_token, is_household_deletion_confirmed: true });
          shown_household.hasChanged();
          router.replace('/');
        }}
      />
      <TextLink href="/">Keep my household</TextLink>
    </Page>
  );
}
