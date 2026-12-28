import type { Household } from '@didsheeat/shared';
import { useState } from 'react';

import { useServices } from '@/services';
import { Form, Heading, Paragraph } from '@/ui';

/** The owner's way to invite somebody. Anybody else is told who the owner is. */
export function InviteCaregiver({ household }: { household: Household }) {
  const { api } = useServices();
  const [invited_email, setInvitedEmail] = useState<string>();

  const { caregivers, owner_caregiver_id, signed_in_caregiver_id } = household;
  if (owner_caregiver_id !== signed_in_caregiver_id) {
    const owner = caregivers.find(({ id }) => id === owner_caregiver_id);
    return (
      <Paragraph>{`Only the owner of the household, ${owner?.email}, can invite people.`}</Paragraph>
    );
  }
  return (
    <>
      <Heading>Invite a partner or a sitter</Heading>
      <Form
        key={invited_email}
        fields={[{ name: 'email', label: 'Email address', kind: 'email' }]}
        submit_label="Send the invitation"
        onSubmit={async ({ email }) => {
          await api.inviteCaregiver(email);
          setInvitedEmail(email);
        }}
      />
      {invited_email && (
        <Paragraph>{`Sent to ${invited_email}. The link in it works once, for 7 days.`}</Paragraph>
      )}
    </>
  );
}
