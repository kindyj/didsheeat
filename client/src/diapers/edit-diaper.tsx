import type { Diaper, DiaperWrite } from '@didsheeat/shared';
import { useState } from 'react';

import { readPastWhen, whenAt, WhenField } from '@/days';
import { EditEntry, NoteField, readNote, useEntrySave, type EntryStamp } from '@/entries';
import { useServices } from '@/services';
import { Button, ChoiceRow, Problem } from '@/ui';
import { DIAPER_KINDS } from './diaper-kinds';

interface EditDiaperProps {
  diaper: Diaper;
  onDone: () => void;
}

export function EditDiaper({ diaper, onDone }: EditDiaperProps) {
  const { api } = useServices();
  return (
    <EditEntry
      title="Diaper"
      kind_name="diaper"
      entry={diaper}
      deleteEntry={api.deleteDiaper}
      onDone={onDone}
    >
      <DiaperForm diaper={diaper} onDone={onDone} />
    </EditEntry>
  );
}

function DiaperForm({ diaper, onDone }: EditDiaperProps) {
  const { api, device } = useServices();
  const { baby_id } = diaper;
  const [contents, setContents] = useState({ is_wet: diaper.is_wet, is_dirty: diaper.is_dirty });
  const [note, setNote] = useState(diaper.note ?? '');
  const [when, setWhen] = useState(() => whenAt(diaper.occurred_at_ms, device.utcOffsetMinsAt));
  const { is_sending, problem, save } = useEntrySave<Omit<DiaperWrite, keyof EntryStamp>>({
    kind_name: 'diaper',
    entry: diaper,
    saveEntry: (id, write) => api.saveDiaper(id, write),
    onSaved: onDone,
  });

  const submit = () =>
    save(() => ({
      ...contents,
      baby_id,
      occurred_at_ms: readPastWhen(when, device),
      note: readNote(note),
    }));

  const chosen = DIAPER_KINDS.find(
    (kind) =>
      kind.contents.is_wet === contents.is_wet && kind.contents.is_dirty === contents.is_dirty,
  );
  return (
    <>
      <ChoiceRow
        label="What was in it"
        choices={DIAPER_KINDS}
        value={chosen?.value}
        onChoose={(value) => {
          const kind = DIAPER_KINDS.find((known) => known.value === value);
          if (kind) setContents(kind.contents);
        }}
      />
      <WhenField label="Time" when={when} onChange={setWhen} />
      <NoteField note={note} onChange={setNote} />
      <Problem words={problem} />
      <Button label="Save changes" is_disabled={is_sending} onPress={() => void submit()} />
    </>
  );
}
