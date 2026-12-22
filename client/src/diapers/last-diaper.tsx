import type { Diaper } from '@didsheeat/shared';

import { clockText } from '@/days';
import { agoText, LastEntry } from '@/entries';
import { useServices } from '@/services';
import { dayDiapersText, describeDiaper } from './diaper-words';

interface LastDiaperProps {
  diaper: Diaper | undefined;
  todays: Diaper[];
  now_ms: number;
}

export function LastDiaper({ diaper, todays, now_ms }: LastDiaperProps) {
  const { device } = useServices();
  const today = `${dayDiapersText(todays)} today`;
  if (!diaper)
    return <LastEntry label="Last diaper" words="None in the last 7 days" today={today} />;
  const { occurred_at_ms } = diaper;
  return (
    <LastEntry
      label={`Last diaper at ${clockText(occurred_at_ms, device.utcOffsetMinsAt)}`}
      words={`${describeDiaper(diaper)}, ${agoText(occurred_at_ms, now_ms)}`}
      today={today}
    />
  );
}
