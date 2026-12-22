import type { Feeding } from '@didsheeat/shared';

import { EditEntry } from '@/entries';
import { useServices } from '@/services';
import { BottleForm } from './bottle-form';
import { BreastForm } from './breast-form';

export function EditFeeding({ feeding, onDone }: { feeding: Feeding; onDone: () => void }) {
  const { api } = useServices();
  const FeedingForm = feeding.method === 'bottle' ? BottleForm : BreastForm;
  return (
    <EditEntry
      title={feeding.method === 'bottle' ? 'Bottle' : 'Breast feeding'}
      kind_name="feeding"
      entry={feeding}
      deleteEntry={api.deleteFeeding}
      onDone={onDone}
    >
      <FeedingForm baby_id={feeding.baby_id} feeding={feeding} onSaved={onDone} />
    </EditEntry>
  );
}
