import { useState } from 'react';

import { useServices } from '@/services';
import { Button, Form, Paragraph } from '@/ui';

/** Deletes the caregiver's account, after saying what goes with it. */
export function DeleteAccount() {
  const { api, session } = useServices();
  const [is_asking, setIsAsking] = useState(false);

  if (!is_asking) {
    return <Button label="Delete my account" tone="plain" onPress={() => setIsAsking(true)} />;
  }
  return (
    <>
      <Paragraph>
        Your email address and password are deleted, and this cannot be undone. If nobody else is in
        your household, the babies and every feeding in it are deleted too. If somebody is, they
        keep them, and if you are the owner you have to make one of them the owner first.
      </Paragraph>
      <Form
        submit_label="Delete it for good"
        tone="danger"
        onSubmit={async () => {
          await api.deleteAccount();
          await session.end();
        }}
      />
      <Button label="Keep my account" tone="plain" onPress={() => setIsAsking(false)} />
    </>
  );
}
