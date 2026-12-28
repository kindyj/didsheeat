import type { Household } from '@didsheeat/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { useServices } from '@/services';
import { Button, LoadProblem, Page, Paragraph, QuietText, SetApart } from '@/ui';
import { Confirmation } from './confirmation';
import { useHousehold } from './use-household';

const TO_HOUSEHOLD = { href: '/household', label: 'Household' } as const;

/** One other caregiver, by the id in the address, and what the owner can do about them. */
export function CaregiverScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { loaded: household, problem, reload } = useHousehold();
  const caregiver = household?.caregivers.find((known) => known.id === id);
  return (
    <Page title={caregiver?.email ?? 'Caregiver'} back_link={TO_HOUSEHOLD} has_small_title>
      {problem && <LoadProblem words={problem} onRetry={() => void reload()} />}
      {!household && !problem && <Paragraph>Loading…</Paragraph>}
      {household && !caregiver && <Paragraph>That person is not in your household.</Paragraph>}
      {household && caregiver && (
        <AboutCaregiver key={caregiver.id} household={household} caregiver={caregiver} />
      )}
    </Page>
  );
}

interface AboutCaregiverProps {
  household: Household;
  caregiver: Household['caregivers'][number];
}

function AboutCaregiver({ household, caregiver }: AboutCaregiverProps) {
  const { caregivers, owner_caregiver_id, signed_in_caregiver_id } = household;
  if (caregiver.id === signed_in_caregiver_id) return <Paragraph>This is you.</Paragraph>;
  const owner = caregivers.find(({ id }) => id === owner_caregiver_id);
  return (
    <>
      <Paragraph>Sees and adds to everything recorded in this household.</Paragraph>
      {owner?.id === signed_in_caregiver_id ? (
        <CaregiverControls caregiver={caregiver} />
      ) : (
        <Paragraph>
          {`Only the owner of the household, ${owner?.email}, can remove people or choose another owner.`}
        </Paragraph>
      )}
    </>
  );
}

/**
 * What the owner can do about another caregiver: hand them the role, or remove them. Each question
 * opens where its button was, so that a second press at the same place does not answer it.
 */
function CaregiverControls({ caregiver }: Pick<AboutCaregiverProps, 'caregiver'>) {
  const { api, shown_household } = useServices();
  const router = useRouter();
  const [asking, setAsking] = useState<'removal' | 'hand_over'>();
  const { id, email } = caregiver;
  const stopAsking = () => setAsking(undefined);

  function goBack() {
    // The list this goes back to is not shown again until it has been read again.
    shown_household.caregiversHaveChanged();
    router.dismissTo(TO_HOUSEHOLD.href);
  }

  if (asking === 'hand_over') {
    return (
      <Confirmation
        words={`Make ${email} the owner? The owner is the one who invites and removes people and can delete a baby, so you no longer will be. Invitations you sent that nobody has accepted stop working.`}
        submit_label="Make them the owner"
        cancel_label="Stay the owner"
        onCancel={stopAsking}
        onConfirm={async () => {
          await api.makeOwner(id);
          goBack();
        }}
      />
    );
  }
  return (
    <>
      <Button label="Make them the owner" tone="plain" onPress={() => setAsking('hand_over')} />
      <QuietText>
        The owner invites and removes people and can delete a baby. There is one owner.
      </QuietText>
      <SetApart>
        {asking === 'removal' ? (
          <Confirmation
            words={`Remove ${email} from this household? They get a fresh, empty household of their own. Everything recorded here stays here, including what they added.`}
            submit_label="Remove them"
            cancel_label="Keep them"
            onCancel={stopAsking}
            onConfirm={async () => {
              await api.removeCaregiver(id);
              goBack();
            }}
          />
        ) : (
          <>
            <Button
              label="Remove from the household"
              tone="danger_plain"
              onPress={() => setAsking('removal')}
            />
            <QuietText>
              They get an empty household of their own. What they added stays here.
            </QuietText>
          </>
        )}
      </SetApart>
    </>
  );
}
