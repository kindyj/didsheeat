import { useState } from 'react';

import { useServices } from '@/services';
import { ShownError, useSend } from '@/ui';

/** What a save adds to the contents of a form, whatever the kind of entry. */
export interface EntryStamp {
  utc_offset_mins: number;
  updated_at_ms: number;
}

interface SavedEntry extends EntryStamp {
  id: string;
  occurred_at_ms: number;
}

/** What the server holds after a change: that change, or the one it kept instead. */
export interface KeptEntry {
  is_deleted: boolean;
  updated_at_ms: number;
}

interface EntrySaveOptions<Contents> {
  /** As a caregiver calls it, such as `feeding`. */
  kind_name: string;
  /** The entry to change. Without one an entry is logged. */
  entry: SavedEntry | undefined;
  saveEntry: (id: string, write: Contents & EntryStamp) => Promise<KeptEntry>;
  onSaved: () => void;
}

/** Sends a form's entry. `readContents` throws words for the caregiver when something is missing. */
export function useEntrySave<Contents extends { occurred_at_ms: number }>({
  kind_name,
  entry,
  saveEntry,
  onSaved,
}: EntrySaveOptions<Contents>) {
  const { device } = useServices();
  // Kept for as long as the form, so that trying again does not log a second entry.
  const [id] = useState(() => entry?.id ?? device.makeId());
  const { is_sending, problem, send } = useSend();

  const save = (readContents: () => Contents) =>
    send(async () => {
      const contents = readContents();
      const { occurred_at_ms } = contents;
      const is_same_time = entry?.occurred_at_ms === occurred_at_ms;
      const write = {
        ...contents,
        utc_offset_mins: is_same_time
          ? entry.utc_offset_mins
          : device.utcOffsetMinsAt(occurred_at_ms),
        updated_at_ms: nextChangeMs(device.nowMs(), entry),
      };
      const kept = await saveEntry(id, write);
      if (kept.is_deleted) throw new ShownError(`Another caregiver deleted this ${kind_name}.`);
      if (kept.updated_at_ms !== write.updated_at_ms) throw new ShownError(changedWords(kind_name));
      onSaved();
    });

  return { is_sending, problem, save };
}

/** Newer than the change it is made to, even by a clock that is behind. The newest one is kept. */
export function nextChangeMs(now_ms: number, entry: { updated_at_ms: number } | undefined): number {
  return Math.max(now_ms, (entry?.updated_at_ms ?? 0) + 1);
}

export function changedWords(kind_name: string): string {
  return `Another caregiver has changed this ${kind_name} since. Go back to see it.`;
}
