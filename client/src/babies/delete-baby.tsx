import type { Baby } from '@didsheeat/shared';
import { useState } from 'react';

import { changedWords, nextChangeMs } from '@/entries';
import { useHousehold } from '@/households';
import { useServices } from '@/services';
import {
  Button,
  Paragraph,
  Problem,
  QuietText,
  SetApart,
  ShownError,
  TextField,
  useSend,
} from '@/ui';

interface DeleteBabyProps {
  baby: Baby;
  onDeleted: () => void;
}

/** The owner's way to delete a baby. Nobody else sees it. */
export function DeleteBaby(props: DeleteBabyProps) {
  const { is_owner } = useHousehold();
  const [is_asking, setIsAsking] = useState(false);

  if (!is_owner) return null;
  return (
    <SetApart>
      {/* It stays while the question is asked, which keeps the answer below where the button was. */}
      <QuietText>Only the owner can delete a baby. It is erased for everybody.</QuietText>
      {is_asking ? (
        <ConfirmDeletion {...props} onCancel={() => setIsAsking(false)} />
      ) : (
        <Button label="Delete this baby" tone="danger_plain" onPress={() => setIsAsking(true)} />
      )}
    </SetApart>
  );
}

/** Says what is erased, and does it only once the baby's name has been typed. */
function ConfirmDeletion({
  baby,
  onDeleted,
  onCancel,
}: DeleteBabyProps & { onCancel: () => void }) {
  const { api, device, shown_household } = useServices();
  const { is_sending, problem, send } = useSend();
  const [typed_name, setTypedName] = useState('');
  const { id, name } = baby;

  const deleteForGood = () =>
    send(async () => {
      const kept = await api.deleteBaby(id, nextChangeMs(device.nowMs(), baby));
      if (!kept.is_deleted) throw new ShownError(changedWords('baby'));
      shown_household.babyIsDeleted(id);
      onDeleted();
    });

  return (
    <>
      <Paragraph>
        {`Delete ${name} for everybody in the household? The name, the date of birth, the due date, the sex and every feeding, diaper and weigh-in recorded for ${name} are erased, and a breast timer still running is removed. Pumpings stay. This cannot be undone.`}
      </Paragraph>
      <TextField
        label={`Type ${name} to confirm`}
        autoCapitalize="words"
        autoCorrect={false}
        onChangeText={setTypedName}
      />
      <Problem words={problem} />
      <Button
        label="Delete for good"
        tone="danger"
        // A keyboard may leave a space after a word it completes.
        is_disabled={is_sending || typed_name.trim() !== name}
        onPress={() => void deleteForGood()}
      />
      <Button label="Keep this baby" tone="plain" onPress={onCancel} />
    </>
  );
}
