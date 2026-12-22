import { useServices } from '@/services';
import { Form } from '@/ui';

export function SignOutButton() {
  const { session, sign_outs } = useServices();
  return (
    <Form
      submit_label="Sign out"
      onSubmit={async () => {
        const token = session.getToken();
        if (token !== undefined) await sign_outs.add(token);
        await session.end();
        // Not waited for: this device is signed out whether or not the server can be reached.
        void sign_outs.sendAll();
      }}
    />
  );
}
