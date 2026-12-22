import type { Diaper, Feeding, Pumping, WeighIn } from '@didsheeat/shared';

import { describeDiaper, EditDiaper } from '@/diapers';
import { describeFeeding, EditFeeding } from '@/feedings';
import { describePumping, EditPumping } from '@/pumpings';
import { weightText, type DisplayUnits } from '@/units';
import { EditWeighIn } from '@/weigh-ins';

/** What was recorded on one day, each kind the earliest first. */
export interface DayLists {
  feedings: Feeding[];
  diapers: Diaper[];
  pumpings: Pumping[];
  weigh_ins: WeighIn[];
}

export type DayEntry =
  | { kind: 'feeding'; entry: Feeding }
  | { kind: 'diaper'; entry: Diaper }
  | { kind: 'pumping'; entry: Pumping }
  | { kind: 'weigh_in'; entry: WeighIn };

/** Every kind in one list, the newest first. */
export function newestFirst({ feedings, diapers, pumpings, weigh_ins }: DayLists): DayEntry[] {
  const day_entries: DayEntry[] = [
    ...feedings.map((entry) => ({ kind: 'feeding' as const, entry })),
    ...diapers.map((entry) => ({ kind: 'diaper' as const, entry })),
    ...pumpings.map((entry) => ({ kind: 'pumping' as const, entry })),
    ...weigh_ins.map((entry) => ({ kind: 'weigh_in' as const, entry })),
  ];
  return day_entries
    .sort((one, other) => one.entry.occurred_at_ms - other.entry.occurred_at_ms)
    .reverse();
}

export function describeEntry({ kind, entry }: DayEntry, units: DisplayUnits): string {
  switch (kind) {
    case 'feeding':
      return describeFeeding(entry, units);
    case 'diaper':
      return `${describeDiaper(entry)} diaper`;
    case 'pumping':
      return describePumping(entry, units);
    case 'weigh_in':
      return `Weighed ${weightText(entry.weight_grams, units)}`;
  }
}

/** The form of the entry's own kind. */
export function EditDayEntry({ editing, onDone }: { editing: DayEntry; onDone: () => void }) {
  const { kind, entry } = editing;
  switch (kind) {
    case 'feeding':
      return <EditFeeding feeding={entry} onDone={onDone} />;
    case 'diaper':
      return <EditDiaper diaper={entry} onDone={onDone} />;
    case 'pumping':
      return <EditPumping pumping={entry} onDone={onDone} />;
    case 'weigh_in':
      return <EditWeighIn weigh_in={entry} onDone={onDone} />;
  }
}
