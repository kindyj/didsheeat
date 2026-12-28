import type { Baby, Pumping } from '@didsheeat/shared';

import { dayOf } from '@/days';
import { dayDiapersText, LastDiapers } from '@/diapers';
import { SummaryLine } from '@/entries';
import { dayTotalsText, FeedingAmounts, LastFeeding } from '@/feedings';
import { LastPumping } from '@/pumpings';
import { useChoice, useServices } from '@/services';
import { useNow } from '@/ui';
import type { HomeEntries } from './use-home-entries';

interface GlanceProps extends HomeEntries {
  baby: Baby;
  onMeasure: (pumping: Pumping) => void;
}

/** What is read off home: the last of each kind, the amounts, and what today adds up to. */
export function Glance(props: GlanceProps) {
  const { baby, feedings, schedule, diapers, pumpings, onMeasure } = props;
  const { device, display_units } = useServices();
  const units = useChoice(display_units);
  const now_ms = useNow(10_000);

  const dayOfInstant = (at_ms: number) => dayOf(at_ms, device.utcOffsetMinsAt);
  const isToday = ({ occurred_at_ms }: { occurred_at_ms: number }) =>
    dayOfInstant(occurred_at_ms) === dayOfInstant(now_ms);
  const last_pumping = pumpings.at(-1);

  return (
    <>
      <LastFeeding baby_name={baby.name} feeding={feedings.at(-1)} now_ms={now_ms} />
      {schedule && <FeedingAmounts schedule={schedule} feedings={feedings} now_ms={now_ms} />}
      <LastDiapers diapers={diapers} now_ms={now_ms} />
      <SummaryLine label="Today" words={dayTotalsText(feedings.filter(isToday), units)} />
      <SummaryLine words={dayDiapersText(diapers.filter(isToday))} />
      {last_pumping && (
        <LastPumping
          pumping={last_pumping}
          todays={pumpings.filter(isToday)}
          now_ms={now_ms}
          onMeasure={onMeasure}
        />
      )}
    </>
  );
}
