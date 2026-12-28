import { useState } from 'react';

import { useServices } from '@/services';
import { Button, Form, Heading, Paragraph } from '@/ui';

/** Deletes the caregiver's account, after saying what goes with it. */
export function DeleteAccount() {
  const { api, session } = useServices();
  const [is_asking, setIsAsking] = useState(false);

  return (
    <>
      <Heading>Delete my account</Heading>
      {/* It stays while the question is asked, which keeps the answer below where the button was. */}
      <Paragraph>
        Deletes your email address and password, and the babies and every entry too if nobody else
        is in your household. It asks once more first.
      </Paragraph>
      {is_asking ? (
        <>
          <Paragraph>
            Your email address and password are deleted, and this cannot be undone. If nobody else
            is in your household, the babies and every feeding in it are deleted too. If somebody
            is, they keep them, and if you are the owner you have to make one of them the owner
            first.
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
      ) : (
        <Button label="Delete my account" tone="danger_plain" onPress={() => setIsAsking(true)} />
      )}
    </>
  );
}
