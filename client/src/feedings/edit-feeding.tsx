import type { Feeding } from '@didsheeat/shared';
import { useState } from 'react';

import { useServices } from '@/services';
import { Button, Page, Paragraph, Problem, ShownError, useSend } from '@/ui';
import { BottleForm } from './bottle-form';
import { BreastForm } from './breast-form';
import { nextChangeMs } from './use-feeding-save';

interface EditFeedingProps {
  feeding: Feeding;
  /** Goes back to the day, whether or not anything was changed. */
  onDone: () => void;
}

export function EditFeeding({ feeding, onDone }: EditFeedingProps) {
  const FeedingForm = feeding.method === 'bottle' ? BottleForm : BreastForm;
  return (
    <Page title={feeding.method === 'bottle' ? 'Bottle' : 'Breast feeding'}>
      <FeedingForm baby_id={feeding.baby_id} feeding={feeding} onSaved={onDone} />
      <Button label="Back to the day" tone="plain" onPress={onDone} />
      <DeleteFeeding feeding={feeding} onDeleted={onDone} />
    </Page>
  );
}

function DeleteFeeding({ feeding, onDeleted }: { feeding: Feeding; onDeleted: () => void }) {
  const { api, device } = useServices();
  const { is_sending, problem, send } = useSend();
  const [is_asking, setIsAsking] = useState(false);

  if (!is_asking) {
    return <Button label="Delete this feeding" tone="plain" onPress={() => setIsAsking(true)} />;
  }
  const deleteForGood = () =>
    send(async () => {
      const kept = await api.deleteFeeding(feeding.id, nextChangeMs(device.nowMs(), feeding));
      if (!kept.is_deleted) {
        throw new ShownError(
          'Another caregiver has changed this feeding since. Go back to see it.',
        );
      }
      onDeleted();
    });
  return (
    <>
      <Paragraph>Delete this feeding for everybody in the household? There is no undo.</Paragraph>
      <Problem words={problem} />
      <Button
        label="Delete for good"
        tone="danger"
        is_disabled={is_sending}
        onPress={() => void deleteForGood()}
      />
      <Button label="Keep it" tone="plain" onPress={() => setIsAsking(false)} />
    </>
  );
}
