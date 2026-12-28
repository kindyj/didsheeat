import type { Household } from '@didsheeat/shared';
import { useState } from 'react';

import { useServices } from '@/services';
import { Button, Heading, Paragraph } from '@/ui';
import { Confirmation } from './confirmation';

/**
 * The way out of a household shared with others. The server refuses an owner who has not handed
 * over, so that one is told why instead, in the server's own words.
 */
export function LeaveHousehold({ household }: { household: Household }) {
  const { caregivers, owner_caregiver_id, signed_in_caregiver_id } = household;
  if (caregivers.length < 2) return null;
  return (
    <>
      <Heading>Leave this household</Heading>
      {owner_caregiver_id === signed_in_caregiver_id ? (
        <Paragraph>
          You are the owner of a household with other people in it. Make another caregiver its owner
          first.
        </Paragraph>
      ) : (
        <Leaving />
      )}
    </>
  );
}

function Leaving() {
  const { api, shown_household } = useServices();
  const [is_asking, setIsAsking] = useState(false);

  if (!is_asking) {
    return (
      <>
        <Paragraph>
          You get an empty household of your own. What you added stays in this one. It asks once
          more first.
        </Paragraph>
        <Button
          label="Leave this household"
          tone="danger_plain"
          onPress={() => setIsAsking(true)}
        />
      </>
    );
  }
  return (
    <Confirmation
      words="Leave this household? You will get a fresh, empty household of your own. The babies and everything recorded stay with the household you leave, and you will no longer see them."
      submit_label="Yes, leave"
      cancel_label="Stay in this household"
      onCancel={() => setIsAsking(false)}
      onConfirm={async () => {
        await api.leaveHousehold();
        shown_household.hasChanged();
      }}
    />
  );
}
