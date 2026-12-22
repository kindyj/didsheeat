import { useState } from 'react';

import { readPastWhen, whenAt, WhenField } from '@/days';
import { useChoice, useServices } from '@/services';
import { readVolume, UNIT_NAMES, volumeNumber } from '@/units';
import { Button, ChoiceRow, Problem, ShownError, TextField } from '@/ui';
import { NoteField, readNote } from './note-field';
import { useFeedingSave, type FeedingFormProps } from './use-feeding-save';

const CONTENTS = [
  { value: 'breast_milk', label: 'Breast milk' },
  { value: 'formula', label: 'Formula' },
  { value: 'fortified_breast_milk', label: 'Fortified breast milk' },
] as const;

export function BottleForm(props: FeedingFormProps) {
  const { device, display_units } = useServices();
  const units = useChoice(display_units);
  const { is_sending, problem, save } = useFeedingSave(props);

  const bottle = props.feeding?.method === 'bottle' ? props.feeding : undefined;
  const [contents, setContents] = useState(bottle?.contents);
  const [amount, setAmount] = useState(() => (bottle ? volumeNumber(bottle.volume_ml, units) : ''));
  const [is_from_freezer, setIsFromFreezer] = useState(bottle?.is_from_freezer ?? false);
  const [note, setNote] = useState(bottle?.note ?? '');
  const [when, setWhen] = useState(() =>
    whenAt(bottle?.occurred_at_ms ?? device.nowMs(), device.utcOffsetMinsAt),
  );

  const submit = () =>
    save(() => {
      if (!contents) throw new ShownError('Choose what was in the bottle.');
      const volume_ml = readVolume(amount, units);
      if (volume_ml === undefined) {
        const most = volumeNumber(units === 'us' ? 1981 : 2000, units);
        throw new ShownError(`Enter the amount in ${UNIT_NAMES[units]}, up to ${most}.`);
      }
      const bottle_contents = {
        method: 'bottle',
        volume_ml,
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
        onChangeText={setAmount}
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
