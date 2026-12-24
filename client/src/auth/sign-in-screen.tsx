import { LegalLinks } from '@/legal';
import { useServices } from '@/services';
import { Form, Page, TextLink, ThemeChoice } from '@/ui';
import { GoogleButton } from './google-button';
import { TermsAgreement } from './terms-agreement';

export function SignInForm() {
  const { api, session } = useServices();
  return (
    <Form
      fields={[
        { name: 'email', label: 'Email address', kind: 'email' },
        { name: 'password', label: 'Password', kind: 'password' },
      ]}
      submit_label="Sign in"
      onSubmit={async (credentials) => {
        const { token } = await api.signIn(credentials);
        await session.start(token);
      }}
    />
  );
}

export function SignInScreen() {
  return (
    <Page title="Sign in to Did She Eat">
      <SignInForm />
      <GoogleButton label="Sign in with Google" />
      <TextLink href="/forgot-password">Forgot your password?</TextLink>
      <TextLink href="/sign-up">Create an account</TextLink>
      <ThemeChoice />
      <TermsAgreement />
      <LegalLinks />
    </Page>
  );
}
