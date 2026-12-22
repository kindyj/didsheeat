import { useServices } from '@/services';
import { Form } from '@/ui';

export function SignOutButton() {
  const { api, session } = useServices();
  return (
    <Form
      submit_label="Sign out"
      onSubmit={async () => {
        // Asked first, while there is a token to send. This device signs out whatever the answer,
        // and without waiting for it, so that it also works offline.
        api.signOut().catch(() => undefined);
        await session.end();
      }}
    />
  );
}
