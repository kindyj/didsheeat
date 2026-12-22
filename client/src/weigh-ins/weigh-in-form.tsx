import type { WeighIn, WeighInWrite } from '@didsheeat/shared';
import { useState } from 'react';

import { readPastWhen, whenAt, WhenField } from '@/days';
import { NoteField, readNote, useEntrySave, type EntryStamp } from '@/entries';
import { useChoice, useServices } from '@/services';
import { Button, Problem, ShownError, TextField } from '@/ui';
import { NO_WEIGHT, readWeight, typedWeight, type TypedWeight } from '@/units';

interface WeighInFormProps {
  baby_id: string;
  /** The weigh-in to change. Without one a weigh-in is logged. */
  weigh_in?: WeighIn;
  onSaved: () => void;
}

const FIELDS = {
  us: [
    { name: 'pounds', label: 'Pounds' },
    { name: 'ounces', label: 'Ounces' },
  ],
  metric: [{ name: 'kilograms', label: 'Weight in kg' }],
} as const;

const PROBLEMS = {
  us: 'Enter whole pounds, and ounces below 16, from 7.1 oz to 110 lb.',
  metric: 'Enter the weight in kg, from 0.2 to 50.',
};

export function WeighInForm({ baby_id, weigh_in, onSaved }: WeighInFormProps) {
  const { api, device, display_units } = useServices();
  const units = useChoice(display_units);
  const { is_sending, problem, save } = useEntrySave<Omit<WeighInWrite, keyof EntryStamp>>({
    kind_name: 'weigh-in',
    entry: weigh_in,
    saveEntry: (id, write) => api.saveWeighIn(id, write),
    onSaved,
  });

  const [typed, setTyped] = useState<TypedWeight>(() =>
    weigh_in ? typedWeight(weigh_in.weight_grams, units) : NO_WEIGHT,
  );
  const [note, setNote] = useState(weigh_in?.note ?? '');
  const [when, setWhen] = useState(() =>
    whenAt(weigh_in?.occurred_at_ms ?? device.nowMs(), device.utcOffsetMinsAt),
  );

  const submit = () =>
    save(() => {
      const weight_grams = readWeight(typed, units);
      if (weight_grams === undefined) throw new ShownError(PROBLEMS[units]);
      return {
        baby_id,
        weight_grams,
        occurred_at_ms: readPastWhen(when, device),
        note: readNote(note),
      };
    });

  return (
    <>
      {FIELDS[units].map(({ name, label }) => (
        <TextField
          key={name}
          label={label}
          value={typed[name]}
          inputMode="decimal"
          onChangeText={(text) => setTyped({ ...typed, [name]: text })}
        />
      ))}
      <WhenField label="Time" when={when} onChange={setWhen} />
      <NoteField note={note} onChange={setNote} />
      <Problem words={problem} />
      <Button
        label={weigh_in ? 'Save changes' : 'Save weigh-in'}
        is_disabled={is_sending}
        onPress={() => void submit()}
      />
    </>
  );
}
