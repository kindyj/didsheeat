import { useState } from 'react';

import { useServices } from '@/services';
import { Button, Form, Heading, Paragraph } from '@/ui';

/** Deletes the caregiver's account, after saying what goes with it. */
export function DeleteAccount() {
  const { api, session } = useServices();
  const [is_asking, setIsAsking] = useState(false);

  if (!is_asking) {
    return (
      <>
        <Heading>Delete my account</Heading>
        <Paragraph>Deletes your email address and password. It asks once more first.</Paragraph>
        <Button label="Delete my account" tone="danger_plain" onPress={() => setIsAsking(true)} />
      </>
    );
  }
  return (
    <>
      <Heading>Delete my account</Heading>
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
