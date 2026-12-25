import type { Household } from '@didsheeat/shared';
import { Fragment, useEffect, useState } from 'react';

import { useServices } from '@/services';
import { Form, Heading, LoadProblem, Paragraph, useLoaded } from '@/ui';
import { CaregiverControls } from './caregiver-controls';
import { LeaveHousehold } from './leave-household';

/** Who tracks the same babies, the owner's ways to change that, and the way to leave. */
export function HouseholdSection() {
  const { api, shown_household } = useServices();
  const { loaded: household, problem, reload } = useLoaded(api.getHousehold);
  const household_id = household?.id;
  useEffect(() => {
    if (household_id !== undefined) shown_household.seeHousehold(household_id);
  }, [household_id, shown_household]);

  const is_owner = household?.owner_caregiver_id === household?.signed_in_caregiver_id;
  return (
    <>
      <Heading>Household</Heading>
      {problem && <LoadProblem words={problem} onRetry={() => void reload()} />}
      {household?.caregivers.map((caregiver) => {
        const is_signed_in_caregiver = caregiver.id === household.signed_in_caregiver_id;
        return (
          <Fragment key={caregiver.id}>
            <Paragraph>
              {is_signed_in_caregiver ? `${caregiver.email} (you)` : caregiver.email}
            </Paragraph>
            {is_owner && !is_signed_in_caregiver && (
              <CaregiverControls caregiver={caregiver} onChanged={reload} />
            )}
          </Fragment>
        );
      })}
      {household && <Inviting household={household} />}
      {household && household.caregivers.length > 1 && <LeaveHousehold />}
    </>
  );
}

function Inviting({ household }: { household: Household }) {
  const { api } = useServices();
  const [invited_email, setInvitedEmail] = useState<string>();

  const { caregivers, owner_caregiver_id, signed_in_caregiver_id } = household;
  if (owner_caregiver_id !== signed_in_caregiver_id) {
    const owner = caregivers.find(({ id }) => id === owner_caregiver_id);
    return (
      <Paragraph>{`Only the owner of the household, ${owner?.email}, can invite people.`}</Paragraph>
    );
  }
  return (
    <>
      <Paragraph>
        Invite a partner or a sitter. They will see and add to everything recorded here.
      </Paragraph>
      <Form
        key={invited_email}
        fields={[{ name: 'email', label: 'Email address', kind: 'email' }]}
        submit_label="Send the invitation"
        onSubmit={async ({ email }) => {
          await api.inviteCaregiver(email);
          setInvitedEmail(email);
        }}
      />
      {invited_email && (
        <Paragraph>{`Sent to ${invited_email}. The link in it works once, for 7 days.`}</Paragraph>
      )}
    </>
  );
}
