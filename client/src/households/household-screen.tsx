import type { Household } from '@didsheeat/shared';

import { Card, CardLink, CardRow, LoadProblem, Page, Paragraph, QuietText } from '@/ui';
import { InviteCaregiver } from './invite-caregiver';
import { useHousehold } from './use-household';

/** Who tracks the same babies, and the owner's ways to change that. */
export function HouseholdScreen() {
  const { loaded: household, problem, reload } = useHousehold();
  return (
    <Page title="Household" back_link={{ href: '/settings', label: 'Settings' }}>
      {problem && <LoadProblem words={problem} onRetry={() => void reload()} />}
      {!household && !problem && <Paragraph>Loading…</Paragraph>}
      {household && (
        <>
          <QuietText>
            {household.caregivers.length > 1
              ? 'These people see and add to everything recorded here.'
              : 'Somebody you invite sees and adds to everything recorded here.'}
          </QuietText>
          <Caregivers household={household} />
          <InviteCaregiver household={household} />
        </>
      )}
    </Page>
  );
}

/** Each caregiver. The owner is led to what can be done about the others. */
function Caregivers({ household }: { household: Household }) {
  const { caregivers, owner_caregiver_id, signed_in_caregiver_id } = household;
  const is_owner = owner_caregiver_id === signed_in_caregiver_id;
  return (
    <Card>
      {caregivers.map(({ id, email }) => {
        const is_signed_in_caregiver = id === signed_in_caregiver_id;
        if (is_owner && !is_signed_in_caregiver) {
          return <CardLink key={id} href={`/caregiver?id=${id}`} label={email} />;
        }
        return (
          <CardRow
            key={id}
            label={is_signed_in_caregiver ? `${email} (you)` : email}
            mark={id === owner_caregiver_id ? 'Owner' : undefined}
          />
        );
      })}
    </Card>
  );
}
