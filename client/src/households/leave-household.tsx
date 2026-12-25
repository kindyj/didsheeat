import { useState } from 'react';

import { useServices } from '@/services';
import { Button } from '@/ui';
import { Confirmation } from './confirmation';

/** The way out of a household shared with others. */
export function LeaveHousehold() {
  const { api, shown_household } = useServices();
  const [is_asking, setIsAsking] = useState(false);

  if (!is_asking) {
    return <Button label="Leave this household" tone="plain" onPress={() => setIsAsking(true)} />;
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
