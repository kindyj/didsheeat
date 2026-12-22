import type { Feeding, FeedingWrite } from '@didsheeat/shared';
import { useState } from 'react';

import { useServices } from '@/services';
import { ShownError, useSend } from '@/ui';

/** What a form knows about a feeding. The rest is the same for every kind. */
export type FeedingContents = OmitFromEach<
  FeedingWrite,
  'baby_id' | 'utc_offset_mins' | 'updated_at_ms'
>;
type OmitFromEach<Union, Key extends PropertyKey> = Union extends unknown
  ? Omit<Union, Key>
  : never;

export interface FeedingFormProps {
  baby_id: string;
  /** The feeding to change. Without one a feeding is logged. */
  feeding?: Feeding;
  onSaved: () => void;
}

/** Sends a form's feeding. `readContents` throws words for the caregiver when something is missing. */
export function useFeedingSave({ baby_id, feeding, onSaved }: FeedingFormProps) {
  const { api, device } = useServices();
  // Kept for as long as the form, so that trying again does not log a second feeding.
  const [id] = useState(() => feeding?.id ?? device.makeId());
  const { send, ...sending } = useSend();

  const save = (readContents: () => FeedingContents) =>
    send(async () => {
      const contents = readContents();
      const { occurred_at_ms } = contents;
      const is_same_time = feeding?.occurred_at_ms === occurred_at_ms;
      const write: FeedingWrite = {
        ...contents,
        baby_id,
        utc_offset_mins: is_same_time
          ? feeding.utc_offset_mins
          : device.utcOffsetMinsAt(occurred_at_ms),
        updated_at_ms: nextChangeMs(device.nowMs(), feeding),
      };
      checkKept(await api.saveFeeding(id, write), write.updated_at_ms);
      onSaved();
    });

  return { ...sending, save };
}

/** Newer than the change it is made to, even by a clock that is behind. The newest one is kept. */
export function nextChangeMs(now_ms: number, feeding: Feeding | undefined): number {
  return Math.max(now_ms, (feeding?.updated_at_ms ?? 0) + 1);
}

/** The server answers with what it holds, which may be another caregiver's newer change. */
function checkKept(
  kept: { is_deleted: boolean; updated_at_ms: number },
  sent_updated_at_ms: number,
): void {
  if (kept.is_deleted) throw new ShownError('Another caregiver deleted this feeding.');
  if (kept.updated_at_ms !== sent_updated_at_ms) {
    throw new ShownError('Another caregiver has changed this feeding since. Go back to see it.');
  }
}
