import { useChoice, useServices } from '@/services';
import { readNumber, readVolume, UNIT_NAMES, volumeNumber } from '@/units';
import { DaysSheet, NumberSheet, PauseSheet, type PartSheetProps } from './part-sheets';
import { amountProblem } from './read-amount';
import { dailySumText, firstRiseText, type SchedulePart } from './sentence-words';

const MOST_FEEDINGS = 24;

function isFeedingsPerDay(count: number | undefined): count is number {
  return count !== undefined && Number.isInteger(count) && count >= 1 && count <= MOST_FEEDINGS;
}

/** The sheet that changes one part of the schedule. Give each opening a key, so it starts afresh. */
export function ScheduleSheet({ part, ...props }: PartSheetProps & { part: SchedulePart }) {
  const { device, display_units } = useServices();
  const units = useChoice(display_units);
  const { volume_ml, step_volume_ml, maximum_volume_ml, feedings_per_day } = props.draft;
  const unit = UNIT_NAMES[units];
  const textOf = (known_ml: number | null | undefined) =>
    known_ml ? volumeNumber(known_ml, units) : '';

  switch (part) {
    case 'feedings':
      return (
        <NumberSheet
          {...props}
          title="Feedings a day"
          label="Feedings per day"
          hint="How many you plan for, breast and bottle together."
          first_text={String(feedings_per_day)}
          read={(text) => {
            const count = readNumber(text);
            return isFeedingsPerDay(count) ? { feedings_per_day: count } : undefined;
          }}
          problem_words={`Enter the feedings per day as a whole number, up to ${MOST_FEEDINGS}.`}
          describe={(changed) => dailySumText(changed, units)}
        />
      );
    case 'bottle':
      return (
        <NumberSheet
          {...props}
          title="In each bottle"
          label="Amount in each bottle now"
          hint="One bottle, not the whole day."
          unit={unit}
          first_text={textOf(volume_ml)}
          read={(text, typed_at_ms) => {
            const typed_ml = readVolume(text, units);
            return typed_ml === undefined
              ? undefined
              : { volume_ml: typed_ml, set_at_ms: typed_at_ms };
          }}
          problem_words={amountProblem(units, 'the amount in each bottle')}
          describe={(changed) => dailySumText(changed, units)}
          note="This is today’s amount, even if today is a day it goes up."
        />
      );
    case 'days':
      return <DaysSheet {...props} />;
    case 'step':
      return (
        <NumberSheet
          {...props}
          title="Goes up by"
          label="Each bottle goes up by"
          hint="Each time it goes up. Not the total for the day."
          unit={unit}
          first_text={textOf(step_volume_ml)}
          read={(text) => {
            const typed_ml = readVolume(text, units);
            return typed_ml === undefined ? undefined : { step_volume_ml: typed_ml };
          }}
          problem_words={amountProblem(units, 'how much each bottle goes up by')}
          describe={(changed) => firstRiseText(changed, units, device.utcOffsetMinsAt)}
        />
      );
    case 'maximum':
      return (
        <NumberSheet
          {...props}
          title="Where it stops"
          label="Maximum in one bottle (optional)"
          hint="It stops going up here. Leave it empty for no maximum."
          unit={unit}
          first_text={textOf(maximum_volume_ml)}
          read={(text) => {
            if (!text.trim()) return { maximum_volume_ml: null };
            const typed_ml = readVolume(text, units);
            return typed_ml === undefined ? undefined : { maximum_volume_ml: typed_ml };
          }}
          problem_words={amountProblem(units, 'the maximum in one bottle')}
        />
      );
    case 'pause':
      return <PauseSheet {...props} />;
  }
}
