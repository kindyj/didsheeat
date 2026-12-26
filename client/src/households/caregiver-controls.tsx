import { useState } from 'react';

import { useServices } from '@/services';
import { Button, ButtonRow } from '@/ui';
import { Confirmation } from './confirmation';

interface CaregiverControlsProps {
  caregiver: { id: string; email: string };
  onChanged: () => Promise<void>;
}

/** What the owner can do about another caregiver: remove them, or hand them the role. */
export function CaregiverControls({ caregiver, onChanged }: CaregiverControlsProps) {
  const { api } = useServices();
  const [asking, setAsking] = useState<'removal' | 'hand_over'>();
  const { id, email } = caregiver;
  const stopAsking = () => setAsking(undefined);

  if (asking === 'removal') {
    return (
      <Confirmation
        words={`Remove ${email} from this household? They get a fresh, empty household of their own. Everything recorded here stays here, including what they added.`}
        submit_label="Remove them"
        cancel_label="Keep them"
        onCancel={stopAsking}
        onConfirm={async () => {
          await api.removeCaregiver(id);
          await onChanged();
        }}
      />
    );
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
          await onChanged();
        }}
      />
    );
  }
  return (
    <ButtonRow>
      <Button label="Remove" tone="plain" onPress={() => setAsking('removal')} />
      <Button label="Make owner" tone="plain" onPress={() => setAsking('hand_over')} />
    </ButtonRow>
  );
}
