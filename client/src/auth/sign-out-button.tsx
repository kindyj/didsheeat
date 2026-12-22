import { useServices } from '@/services';
import { Form } from '@/ui';
import { signOut } from './sign-out';

export function SignOutButton() {
  const services = useServices();
  return <Form submit_label="Sign out" tone="plain" onSubmit={() => signOut(services)} />;
}
