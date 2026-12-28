import { DeleteAccount, SignOutButton } from '@/auth';
import { LeaveHousehold, useHousehold } from '@/households';
import { LegalLinks } from '@/legal';
import { LoadProblem, Page, Paragraph, SetApart } from '@/ui';
import { signedInEmail } from './menu-words';

/** What the caregiver does about their own account. Signing out and deleting it wait for no read. */
export function AccountScreen() {
  const { loaded: household, problem, reload } = useHousehold();
  return (
    <Page title="Account" back_link={{ href: '/settings', label: 'Settings' }}>
      {problem && <LoadProblem words={problem} onRetry={() => void reload()} />}
      {!household && !problem && <Paragraph>Loading…</Paragraph>}
      {household && <Paragraph>{signedInEmail(household)}</Paragraph>}
      <SignOutButton />
      <SetApart>
        {household && <LeaveHousehold household={household} />}
        <DeleteAccount />
      </SetApart>
      <SetApart>
        <LegalLinks />
      </SetApart>
    </Page>
  );
}
