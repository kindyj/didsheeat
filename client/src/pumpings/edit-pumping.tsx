import type { Pumping } from '@didsheeat/shared';

import { EditEntry } from '@/entries';
import { useServices } from '@/services';
import { PumpingForm } from './pumping-form';

interface EditPumpingProps {
  pumping: Pumping;
  /** Whether it is opened to give a pumping that a timer wrote its amounts. */
  is_measuring?: boolean;
  onDone: () => void;
}

export function EditPumping({ pumping, is_measuring = false, onDone }: EditPumpingProps) {
  const { api } = useServices();
  return (
    <EditEntry
      title={is_measuring ? 'How much was pumped?' : 'Pumping'}
      kind_name="pumping"
      entry={pumping}
      deleteEntry={api.deletePumping}
      back_label={is_measuring ? 'Add the amounts later' : undefined}
      onDone={onDone}
    >
      <PumpingForm pumping={pumping} onSaved={onDone} />
    </EditEntry>
  );
}
