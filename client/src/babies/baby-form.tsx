import type { Baby } from '@didsheeat/shared';
import { useState } from 'react';

import { useServices } from '@/services';
import { Form, ShownError } from '@/ui';

interface BabyFormProps {
  /** The baby to change. Without one a baby is added. */
  baby?: Baby;
  onSaved: (baby: Baby) => void | Promise<void>;
}

export function BabyForm({ baby, onSaved }: BabyFormProps) {
  const { api, device } = useServices();
  // Kept for as long as the form, so that trying again does not add a second baby.
  const [id] = useState(() => baby?.id ?? device.makeId());
  return (
    <Form
      fields={[
        { name: 'name', label: 'Name', kind: 'baby_name', first_text: baby?.name },
        {
          name: 'date_of_birth',
          label: 'Date of birth (optional)',
          kind: 'date_of_birth',
          first_text: baby?.date_of_birth ?? undefined,
        },
      ]}
      submit_label={baby ? 'Save changes' : 'Add baby'}
      onSubmit={async ({ name, date_of_birth }) => {
        const saved = await api.saveBaby(id, {
          name,
          date_of_birth: date_of_birth || null,
          // Newer than the change it is made to, even by a clock that is behind.
          updated_at_ms: Math.max(device.nowMs(), (baby?.updated_at_ms ?? 0) + 1),
        });
        if (saved.is_deleted) throw new ShownError('Another caregiver deleted this baby.');
        await onSaved(saved);
      }}
    />
  );
}
