import { useState } from 'react';

import { readPastWhen, whenAt, WhenField } from '@/days';
import { NoteField, readNote } from '@/entries';
import { useChoice, useServices } from '@/services';
import { UNIT_NAMES, volumeNumber } from '@/units';
import { Button, ChoiceRow, Problem, ShownError, TextField } from '@/ui';
import { readAmount } from './read-amount';
import { useFeedingSave, type FeedingFormProps } from './use-feeding-save';

const CONTENTS = [
  { value: 'breast_milk', label: 'Breast milk' },
  { value: 'formula', label: 'Formula' },
  { value: 'fortified_breast_milk', label: 'Fortified breast milk' },
] as const;

interface BottleFormProps extends FeedingFormProps {
  /** What a new bottle starts with, which may come after the form is shown. What is typed goes before it. */
  first_volume_ml?: number | undefined;
}

export function BottleForm({ first_volume_ml, ...props }: BottleFormProps) {
  const { device, display_units } = useServices();
  const units = useChoice(display_units);
  const { is_sending, problem, save } = useFeedingSave(props);

  const bottle = props.feeding?.method === 'bottle' ? props.feeding : undefined;
  const [contents, setContents] = useState(bottle?.contents);
  const [typed_amount, setTypedAmount] = useState<string>();
  const start_volume_ml = bottle?.volume_ml ?? first_volume_ml;
  const start_amount = start_volume_ml === undefined ? '' : volumeNumber(start_volume_ml, units);
  const amount = typed_amount ?? start_amount;
  const [is_from_freezer, setIsFromFreezer] = useState(bottle?.is_from_freezer ?? false);
  const [note, setNote] = useState(bottle?.note ?? '');
  const [when, setWhen] = useState(() =>
    whenAt(bottle?.occurred_at_ms ?? device.nowMs(), device.utcOffsetMinsAt),
  );

  const submit = () =>
    save(() => {
      if (!contents) throw new ShownError('Choose what was in the bottle.');
      const bottle_contents = {
        method: 'bottle',
        volume_ml: readAmount(amount, units, 'the amount'),
        occurred_at_ms: readPastWhen(when, device),
        note: readNote(note),
      } as const;
      return contents === 'formula'
        ? { ...bottle_contents, contents, is_from_freezer: false }
        : { ...bottle_contents, contents, is_from_freezer };
    });

  return (
    <>
      <ChoiceRow
        label="What was in it"
        choices={CONTENTS}
        value={contents}
        onChoose={setContents}
      />
      {contents !== undefined && contents !== 'formula' && (
        <ChoiceRow
          label="Where the milk came from"
          choices={[
            { value: 'fresh', label: 'Not frozen' },
            { value: 'freezer', label: 'From the freezer' },
          ]}
          value={is_from_freezer ? 'freezer' : 'fresh'}
          onChoose={(source) => setIsFromFreezer(source === 'freezer')}
        />
      )}
      <TextField
        label={`Amount in ${UNIT_NAMES[units]}`}
        value={amount}
        inputMode="decimal"
        onChangeText={setTypedAmount}
      />
      <WhenField label="Time" when={when} onChange={setWhen} />
      <NoteField note={note} onChange={setNote} />
      <Problem words={problem} />
      <Button
        label={bottle ? 'Save changes' : 'Save feeding'}
        is_disabled={is_sending}
        onPress={() => void submit()}
      />
    </>
  );
}
