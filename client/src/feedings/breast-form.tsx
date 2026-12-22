import { useState } from 'react';

import { NoteField, readNote, SpanFields, useSpan } from '@/entries';
import { Button, ChoiceRow, Problem, ShownError } from '@/ui';
import { useFeedingSave, type FeedingFormProps } from './use-feeding-save';

const SIDES = [
  { value: 'left', label: 'Left' },
  { value: 'both', label: 'Both' },
  { value: 'right', label: 'Right' },
] as const;

export function BreastForm(props: FeedingFormProps) {
  const { is_sending, problem, save } = useFeedingSave(props);

  const saved = props.feeding?.method === 'breast' ? props.feeding : undefined;
  const [side, setSide] = useState(saved?.side);
  const [note, setNote] = useState(saved?.note ?? '');
  const span = useSpan(saved);

  const submit = () =>
    save(() => {
      if (!side) throw new ShownError('Choose a side.');
      return { method: 'breast', side, ...span.read(), note: readNote(note) };
    });

  return (
    <>
      <ChoiceRow label="Side" choices={SIDES} value={side} onChoose={setSide} />
      <SpanFields span={span} />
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
