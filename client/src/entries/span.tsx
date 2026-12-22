import { useState } from 'react';

import { readPastWhen, whenAt, WhenField } from '@/days';
import { useServices } from '@/services';
import { ShownError, TextField } from '@/ui';
import { readDuration } from './entry-words';

interface SavedSpan {
  occurred_at_ms: number;
  duration_secs: number;
}

/**
 * When something that lasted a while happened, as a form asks for it. A new one is entered as it
 * finishes, so the time is its end. A saved one is known by its start.
 */
export function useSpan(saved: SavedSpan | undefined) {
  const { device } = useServices();
  const saved_minutes = saved ? String(Math.round(saved.duration_secs / 60)) : '';
  const [minutes, setMinutes] = useState(saved_minutes);
  const [when, setWhen] = useState(() =>
    whenAt(saved?.occurred_at_ms ?? device.nowMs(), device.utcOffsetMinsAt),
  );

  function read(): SavedSpan {
    // Minutes nobody touched keep the seconds they were rounded from.
    const duration_secs =
      saved && minutes === saved_minutes ? saved.duration_secs : readDuration(minutes);
    if (duration_secs === undefined) {
      throw new ShownError('Enter how many minutes it lasted, up to 1440.');
    }
    const chosen_ms = readPastWhen(when, device);
    return { duration_secs, occurred_at_ms: saved ? chosen_ms : chosen_ms - duration_secs * 1000 };
  }

  const time_label = saved ? 'Time it started' : 'Time it ended';
  return { minutes, setMinutes, when, setWhen, time_label, read };
}

export function SpanFields({ span }: { span: ReturnType<typeof useSpan> }) {
  return (
    <>
      <TextField
        label="Minutes"
        value={span.minutes}
        inputMode="decimal"
        onChangeText={span.setMinutes}
      />
      <WhenField label={span.time_label} when={span.when} onChange={span.setWhen} />
    </>
  );
}
