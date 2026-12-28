import type { WeighIn, WeighInWrite } from '@didsheeat/shared';
import { useState } from 'react';

import { readPastWhen, whenAt, WhenField } from '@/days';
import { NoteField, readNote, useEntrySave, type EntryStamp } from '@/entries';
import { useServices } from '@/services';
import { Button, ChoiceRow, Problem, ShownError } from '@/ui';
import { useWeighInUnits, WeighInUnitsChoice } from './weigh-in-units';
import { firstWeighing, readWeighing } from './weighing';
import { WeighingFields } from './weighing-fields';

interface WeighInFormProps {
  baby_id: string;
  /** The weigh-in to change. Without one a weigh-in is logged. */
  weigh_in?: WeighIn;
  onSaved: () => void;
}

const CLOTHES = [
  { value: 'clothed', label: 'Clothed' },
  { value: 'unclothed', label: 'Unclothed' },
] as const;

export function WeighInForm({ baby_id, weigh_in, onSaved }: WeighInFormProps) {
  const { api, device } = useServices();
  const units = useWeighInUnits();
  const { is_sending, problem, save } = useEntrySave<Omit<WeighInWrite, keyof EntryStamp>>({
    kind_name: 'weigh-in',
    entry: weigh_in,
    saveEntry: (id, write) => api.saveWeighIn(id, write),
    onSaved,
  });

  const [weighing, setWeighing] = useState(() => firstWeighing(weigh_in?.weight_grams, units));
  const [is_clothed, setIsClothed] = useState(weigh_in?.is_clothed ?? null);
  const [note, setNote] = useState(weigh_in?.note ?? '');
  const [when, setWhen] = useState(() =>
    whenAt(weigh_in?.occurred_at_ms ?? device.nowMs(), device.utcOffsetMinsAt),
  );

  const submit = () =>
    save(() => {
      const weight_grams = readWeighing(weighing, units);
      // One from before it was asked may go on saying neither.
      if (is_clothed === null && !weigh_in) throw new ShownError('Choose clothed or unclothed.');
      return {
        baby_id,
        weight_grams,
        is_clothed,
        occurred_at_ms: readPastWhen(when, device),
        note: readNote(note),
      };
    });

  // A reading typed in one unit would be read as the other, so no typed weight outlasts its units.
  const emptyWeights = () => setWeighing({ ...firstWeighing(undefined, units), way: weighing.way });

  return (
    <>
      {!weigh_in && <WeighInUnitsChoice onChange={emptyWeights} />}
      <WeighingFields weighing={weighing} units={units} onChange={setWeighing} />
      <ChoiceRow
        label="Clothes"
        choices={CLOTHES}
        value={is_clothed === null ? undefined : is_clothed ? 'clothed' : 'unclothed'}
        onChoose={(clothes) => setIsClothed(clothes === 'clothed')}
      />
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
