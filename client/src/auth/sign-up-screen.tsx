import { useRouter } from 'expo-router';

import { LegalLinks } from '@/legal';
import { useServices } from '@/services';
import { Form, Page, Paragraph, TextLink } from '@/ui';
import { GoogleButton } from './google-button';

export function SignUpScreen() {
  const { api } = useServices();
  const router = useRouter();
  return (
    <Page title="Create an account">
      <Form
        fields={[
          { name: 'email', label: 'Email address', kind: 'email' },
          { name: 'password', label: 'Password (at least 10 characters)', kind: 'new_password' },
        ]}
        submit_label="Create account"
        onSubmit={async (sign_up) => {
          await api.signUp(sign_up);
          // Replaced, so that the filled-in form is not kept underneath.
          router.replace('/check-your-email');
        }}
      />
      <GoogleButton label="Sign up with Google" />
      <TextLink href="/sign-in">I already have an account</TextLink>
      <Paragraph>
        By creating an account or using the service you agree to the terms of use.
      </Paragraph>
      <LegalLinks />
    </Page>
  );
}
