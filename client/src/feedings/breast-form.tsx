import { useState } from 'react';

import { readPastWhen, whenAt, WhenField } from '@/days';
import { useServices } from '@/services';
import { Button, ChoiceRow, Problem, ShownError, TextField } from '@/ui';
import { readDuration } from './feeding-words';
import { NoteField, readNote } from './note-field';
import { useFeedingSave, type FeedingFormProps } from './use-feeding-save';

const SIDES = [
  { value: 'left', label: 'Left' },
  { value: 'both', label: 'Both' },
  { value: 'right', label: 'Right' },
] as const;

/** A new one is entered as it finishes, so it asks for the end. A saved one is known by its start. */
export function BreastForm(props: FeedingFormProps) {
  const { device } = useServices();
  const { is_sending, problem, save } = useFeedingSave(props);

  const saved = props.feeding?.method === 'breast' ? props.feeding : undefined;
  const saved_minutes = saved ? String(Math.round(saved.duration_secs / 60)) : '';
  const [side, setSide] = useState(saved?.side);
  const [minutes, setMinutes] = useState(saved_minutes);
  const [note, setNote] = useState(saved?.note ?? '');
  const [when, setWhen] = useState(() =>
    whenAt(saved?.occurred_at_ms ?? device.nowMs(), device.utcOffsetMinsAt),
  );

  const submit = () =>
    save(() => {
      if (!side) throw new ShownError('Choose a side.');
      // Minutes nobody touched keep the seconds they were rounded from.
      const duration_secs =
        saved && minutes === saved_minutes ? saved.duration_secs : readDuration(minutes);
      if (duration_secs === undefined) {
        throw new ShownError('Enter how many minutes it lasted, up to 1440.');
      }
      const chosen_ms = readPastWhen(when, device);
      return {
        method: 'breast',
        side,
        duration_secs,
        occurred_at_ms: saved ? chosen_ms : chosen_ms - duration_secs * 1000,
        note: readNote(note),
      };
    });

  return (
    <>
      <ChoiceRow label="Side" choices={SIDES} value={side} onChoose={setSide} />
      <TextField label="Minutes" value={minutes} inputMode="decimal" onChangeText={setMinutes} />
      <WhenField
        label={saved ? 'Time it started' : 'Time it ended'}
        when={when}
        onChange={setWhen}
      />
      <NoteField note={note} onChange={setNote} />
      <Problem words={problem} />
      <Button
        label={saved ? 'Save changes' : 'Save feeding'}
        is_disabled={is_sending}
        onPress={() => void submit()}
      />
    </>
  );
}
