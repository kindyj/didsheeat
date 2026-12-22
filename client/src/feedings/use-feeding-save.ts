import type { Feeding, FeedingWrite } from '@didsheeat/shared';

import { useEntrySave, type EntryStamp } from '@/entries';
import { useServices } from '@/services';

/** What a form knows about a feeding. The rest is the same for every kind. */
type FeedingContents = OmitFromEach<FeedingWrite, 'baby_id' | keyof EntryStamp>;
type OmitFromEach<Union, Key extends PropertyKey> = Union extends unknown
  ? Omit<Union, Key>
  : never;

export interface FeedingFormProps {
  baby_id: string;
  /** The feeding to change. Without one a feeding is logged. */
  feeding?: Feeding;
  onSaved: () => void;
}

export function useFeedingSave({ baby_id, feeding, onSaved }: FeedingFormProps) {
  const { api } = useServices();
  return useEntrySave<FeedingContents>({
    kind_name: 'feeding',
    entry: feeding,
    saveEntry: (id, write) => api.saveFeeding(id, { ...write, baby_id }),
    onSaved,
  });
}
