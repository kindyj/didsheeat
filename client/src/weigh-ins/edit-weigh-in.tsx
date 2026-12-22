import type { WeighIn } from '@didsheeat/shared';

import { EditEntry } from '@/entries';
import { useServices } from '@/services';
import { WeighInForm } from './weigh-in-form';

interface EditWeighInProps {
  weigh_in: WeighIn;
  back_label?: string;
  onDone: () => void;
}

export function EditWeighIn({ weigh_in, back_label, onDone }: EditWeighInProps) {
  const { api } = useServices();
  return (
    <EditEntry
      title="Weigh-in"
      kind_name="weigh-in"
      entry={weigh_in}
      deleteEntry={api.deleteWeighIn}
      back_label={back_label}
      onDone={onDone}
    >
      <WeighInForm baby_id={weigh_in.baby_id} weigh_in={weigh_in} onSaved={onDone} />
    </EditEntry>
  );
}
