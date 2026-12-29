import { STASH_USE_DAYS, stashDaysLeft, type Stash } from '@didsheeat/shared';

import { totalVolumeText, type DisplayUnits } from '@/units';

interface Said {
  label: string;
  detail: string;
}

/** How much frozen milk there is. */
export function amountWords({ volume_ml }: Stash, units: DisplayUnits): Said {
  if (volume_ml < 0) {
    return {
      label: 'Amount not known',
      detail:
        `${totalVolumeText(-volume_ml, units)} more came out of the freezer than was recorded ` +
        'going in. Milk frozen before you logged it here is not counted.',
    };
  }
  return {
    label: volume_ml === 0 ? 'None' : totalVolumeText(volume_ml, units),
    detail: 'Frozen now',
  };
}

/** How long it will last, or why that cannot be said. Nothing when there is none to last. */
export function daysLeftWords(stash: Stash, units: DisplayUnits): Said | undefined {
  if (stash.volume_ml <= 0) return undefined;
  if (!stash.has_enough_history) {
    return {
      label: 'Too little history to say how long it lasts',
      detail: `It can be worked out ${STASH_USE_DAYS} days after the first bottle from the freezer.`,
    };
  }
  const days_left = stashDaysLeft(stash);
  if (days_left === undefined) {
    return {
      label: 'No telling how long it lasts',
      detail: `Nothing came out of the freezer in the last ${STASH_USE_DAYS} days.`,
    };
  }
  const daily_ml = Math.round(stash.used_volume_ml / STASH_USE_DAYS);
  return {
    label: `Lasts ${daysText(days_left)}`,
    detail:
      `At ${totalVolumeText(daily_ml, units)} a day, the average that came out of the freezer ` +
      `over the last ${STASH_USE_DAYS} days`,
  };
}

/** Rounded down, so that it does not promise a day the milk does not cover. */
function daysText(days: number): string {
  const whole_days = Math.floor(days);
  if (whole_days === 0) return 'less than a day';
  return `about ${whole_days} ${whole_days === 1 ? 'day' : 'days'}`;
}
