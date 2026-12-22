import type { Pumping, PumpingWrite } from '@didsheeat/shared';
import { useState } from 'react';

import { NoteField, readNote, SpanFields, useEntrySave, useSpan, type EntryStamp } from '@/entries';
import { useChoice, useServices } from '@/services';
import { Button, Paragraph, Problem, ShownError, TextField } from '@/ui';
import { readVolumeOrZero, UNIT_NAMES, volumeNumber, type DisplayUnits } from '@/units';
import { frozenNumber, measuredVolumes, readFrozen, sum } from './pumping-words';

interface PumpingFormProps {
  /** The pumping to change. Without one a pumping is logged. */
  pumping?: Pumping;
  onSaved: () => void;
}

export function PumpingForm({ pumping, onSaved }: PumpingFormProps) {
  const { api, display_units } = useServices();
  const units = useChoice(display_units);
  const { is_sending, problem, save } = useEntrySave<Omit<PumpingWrite, keyof EntryStamp>>({
    kind_name: 'pumping',
    entry: pumping,
    saveEntry: (id, write) => api.savePumping(id, write),
    onSaved,
  });

  const [left, setLeft] = useState(() => sideText(pumping?.left_volume_ml, units));
  const [right, setRight] = useState(() => sideText(pumping?.right_volume_ml, units));
  const [frozen, setFrozen] = useState(() =>
    pumping?.frozen_volume_ml
      ? frozenNumber(pumping.frozen_volume_ml, measuredVolumes(pumping), units)
      : '',
  );
  const [note, setNote] = useState(pumping?.note ?? '');
  const span = useSpan(pumping);

  // The server refuses a frozen amount without milk to freeze, so it is asked for after that.
  const typed_ml = [left, right].map((typed) => readVolumeOrZero(typed, units) ?? 0);
  const is_milk_to_freeze = sum(typed_ml) > 0;

  const submit = () =>
    save(() => {
      const left_volume_ml = readSide('left', left, units);
      const right_volume_ml = readSide('right', right, units);
      const sides_ml = measuredVolumes({ left_volume_ml, right_volume_ml });
      return {
        left_volume_ml,
        right_volume_ml,
        frozen_volume_ml: is_milk_to_freeze ? readFrozen(frozen, sides_ml, units) : null,
        ...span.read(),
        note: readNote(note),
      };
    });

  return (
    <>
      <Paragraph>Leave a side empty if nobody measured it.</Paragraph>
      <TextField
        label={`Left side in ${UNIT_NAMES[units]}`}
        value={left}
        inputMode="decimal"
        onChangeText={setLeft}
      />
      <TextField
        label={`Right side in ${UNIT_NAMES[units]}`}
        value={right}
        inputMode="decimal"
        onChangeText={setRight}
      />
      {is_milk_to_freeze && (
        <TextField
          label={`Frozen in ${UNIT_NAMES[units]} (optional)`}
          value={frozen}
          inputMode="decimal"
          onChangeText={setFrozen}
        />
      )}
      <SpanFields span={span} />
      <NoteField note={note} onChange={setNote} />
      <Problem words={problem} />
      <Button
        label={pumping ? 'Save changes' : 'Save pumping'}
        is_disabled={is_sending}
        onPress={() => void submit()}
      />
    </>
  );
}

function sideText(volume_ml: number | null | undefined, units: DisplayUnits): string {
  return typeof volume_ml === 'number' ? volumeNumber(volume_ml, units) : '';
}

/** Null when it was left empty, which is not the same as nothing. */
function readSide(side: 'left' | 'right', typed: string, units: DisplayUnits): number | null {
  if (typed.trim() === '') return null;
  const volume_ml = readVolumeOrZero(typed, units);
  if (volume_ml === undefined) {
    const most = volumeNumber(units === 'us' ? 1981 : 2000, units);
    throw new ShownError(
      `Enter the ${side} side in ${UNIT_NAMES[units]}, up to ${most}, or leave it empty.`,
    );
  }
  return volume_ml;
}
