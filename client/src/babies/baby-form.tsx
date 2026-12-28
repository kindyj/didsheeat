import type { Baby } from '@didsheeat/shared';
import { useState } from 'react';

import { useServices } from '@/services';
import { ChoiceRow, Form, Paragraph, ShownError } from '@/ui';

const SEXES = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'not_said', label: 'Not said' },
] as const;

interface BabyFormProps {
  /** The baby to change. Without one a baby is added. */
  baby?: Baby;
  onSaved: (baby: Baby) => void | Promise<void>;
}

export function BabyForm({ baby, onSaved }: BabyFormProps) {
  const { api, device } = useServices();
  // Kept for as long as the form, so that trying again does not add a second baby.
  const [id] = useState(() => baby?.id ?? device.makeId());
  const [sex, setSex] = useState(baby?.sex ?? null);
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
        {
          name: 'due_date',
          label: 'Due date (optional)',
          kind: 'due_date',
          first_text: baby?.due_date ?? undefined,
        },
      ]}
      submit_label={baby ? 'Save changes' : 'Add baby'}
      onSubmit={async ({ name, date_of_birth, due_date }) => {
        const saved = await api.saveBaby(id, {
          name,
          date_of_birth: date_of_birth || null,
          due_date: due_date || null,
          sex,
          // Newer than the change it is made to, even by a clock that is behind.
          updated_at_ms: Math.max(device.nowMs(), (baby?.updated_at_ms ?? 0) + 1),
        });
        if (saved.is_deleted) throw new ShownError('Another caregiver deleted this baby.');
        await onSaved(saved);
      }}
    >
      <ChoiceRow
        label="Sex (optional)"
        choices={SEXES}
        value={sex ?? 'not_said'}
        onChoose={(chosen) => setSex(chosen === 'not_said' ? null : chosen)}
      />
      <Paragraph>
        With a date of birth and a sex, a weigh-in shows its percentile. The due date is for a baby
        born before 37 weeks, whose percentile goes by the age since that day until 24 months.
      </Paragraph>
    </Form>
  );
}
