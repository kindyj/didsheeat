import { WEEKDAYS } from '@didsheeat/shared';

import { weekdayName, type OffsetAt } from '@/days';
import { elapsedText } from '@/entries';
import { aboutVolumeText, volumeText, type DisplayUnits } from '@/units';
import { clashWords, nextRise, type ScheduleDraft } from './schedule-draft';
import { feedingsText, weekdaysText } from './schedule-words';

const MINUTE_MS = 60_000;
const MINUTES_PER_DAY = 24 * 60;
const NO_BREAK_SPACE = '\u00a0';

/** What a press in the sentence changes. */
export type SchedulePart = 'feedings' | 'bottle' | 'days' | 'step' | 'maximum' | 'pause';

/** A part of the sentence that is pressed to change it. */
export interface PressedPart {
  part: SchedulePart;
  words: string;
  /** The part with the words around it, for whoever hears it apart from the sentence. */
  heard: string;
  /** Nobody has chosen it yet, so it asks. */
  is_missing?: boolean;
  /** What follows it with no space. */
  mark?: string;
}

/** Words as they are read, and the parts that are pressed among them. */
export type Sentence = (string | PressedPart)[];

/** Such as `Ada has [8 feedings] a day, with [90 ml] in each bottle.` */
export function dailySentence(draft: ScheduleDraft, name: string, units: DisplayUnits): Sentence {
  const { volume_ml, feedings_per_day } = draft;
  const feedings = feedingsText(feedings_per_day);
  const amount = volume_ml === undefined ? 'how much?' : volumeText(volume_ml, units);
  return [
    `${name} has`,
    { part: 'feedings', words: feedings, heard: `${name} has ${feedings} a day` },
    'a day, with',
    {
      part: 'bottle',
      words: amount,
      heard: `with ${amount} in each bottle`,
      is_missing: volume_ml === undefined,
    },
    'in each bottle.',
  ];
}

/** Such as `On [Mon and Thu] each bottle goes up by [4 ml] until a bottle has [120 ml].` */
export function risingSentence(draft: ScheduleDraft, units: DisplayUnits): Sentence {
  const { step_volume_ml, step_weekdays, maximum_volume_ml } = draft;
  const step = step_volume_ml === undefined ? 'how much?' : volumeText(step_volume_ml, units);
  return [
    ...daysPart(step_weekdays),
    'each bottle goes up by',
    {
      part: 'step',
      words: step,
      heard: `each bottle goes up by ${step}`,
      is_missing: step_volume_ml === undefined,
    },
    ...maximumPart(maximum_volume_ml, units),
  ];
}

function daysPart(step_weekdays: ScheduleDraft['step_weekdays']): Sentence {
  if (step_weekdays.length === WEEKDAYS.length) {
    return [{ part: 'days', words: 'Every day', heard: 'Every day' }];
  }
  const is_missing = step_weekdays.length === 0;
  const words = is_missing ? 'which days?' : weekdaysText(step_weekdays);
  return ['On', { part: 'days', words, heard: `On ${words}`, is_missing }];
}

function maximumPart(maximum_volume_ml: number | null, units: DisplayUnits): Sentence {
  const part = { part: 'maximum', mark: '.' } as const;
  if (maximum_volume_ml === null) {
    return ['until', { ...part, words: 'you stop it', heard: 'until you stop it' }];
  }
  const words = volumeText(maximum_volume_ml, units);
  return ['until a bottle has', { ...part, words, heard: `until a bottle has ${words}` }];
}

/** Such as `Right now it is [going up].` */
export function stateSentence(
  draft: ScheduleDraft,
  units: DisplayUnits,
  offsetAt: OffsetAt,
): Sentence {
  const words = stateWords(draft, units, offsetAt);
  return [
    'Right now it is',
    { part: 'pause', words, heard: `Right now it is ${words}`, mark: '.' },
  ];
}

function stateWords(draft: ScheduleDraft, units: DisplayUnits, offsetAt: OffsetAt): string {
  const { volume_ml, is_paused } = draft;
  if (is_paused) {
    return volume_ml === undefined ? 'paused' : `paused at ${volumeText(volume_ml, units)}`;
  }
  if (clashWords(draft) || nextRise(draft, offsetAt) !== 'none') return 'going up';
  // With no maximum it is at the most a bottle can be logged with.
  return draft.maximum_volume_ml === null ? 'as high as it goes' : 'at its maximum';
}

/** What the day comes to, such as `That is 720 ml a day, one feeding about every 3 h.` */
export function dayText(draft: ScheduleDraft, units: DisplayUnits): string {
  const { volume_ml, feedings_per_day } = draft;
  const every = `feeding about every ${betweenFeedingsText(feedings_per_day)}.`;
  if (volume_ml === undefined) return `One ${every}`;
  return `That is ${aboutVolumeText(volume_ml, feedings_per_day, units)} a day, one ${every}`;
}

/** To five minutes, as the words around it say `about`. */
function betweenFeedingsText(feedings_per_day: number): string {
  if (feedings_per_day === 1) return `24${NO_BREAK_SPACE}h`;
  const minutes = Math.round(MINUTES_PER_DAY / feedings_per_day / 5) * 5;
  return elapsedText(minutes * MINUTE_MS).replaceAll(' ', NO_BREAK_SPACE);
}

/** Such as `8 feedings of 90 ml is 720 ml a day.` */
export function dailySumText(draft: ScheduleDraft, units: DisplayUnits): string | undefined {
  const { volume_ml, feedings_per_day } = draft;
  if (volume_ml === undefined) return undefined;
  const total = aboutVolumeText(volume_ml, feedings_per_day, units);
  return `${feedingsText(feedings_per_day)} of ${volumeText(volume_ml, units)} is ${total} a day.`;
}

/**
 * What the schedule does next, such as `Next: 94 ml in each bottle from Thu, 752 ml a day.` Nothing
 * while two of the numbers clash, which is said elsewhere.
 */
export function nextText(
  draft: ScheduleDraft,
  units: DisplayUnits,
  offsetAt: OffsetAt,
  today: number,
): string | undefined {
  if (clashWords(draft)) return undefined;
  if (draft.is_paused) return 'While paused, each bottle stays the same.';
  const rise = nextRise(draft, offsetAt);
  if (rise === undefined) return 'The amount goes up by itself on the days you choose.';
  if (rise === 'none') return 'Each bottle stays the same from here.';
  const day = riseDayText(rise.day_number, today);
  const total = aboutVolumeText(rise.volume_ml, draft.feedings_per_day, units);
  return `Next: ${volumeText(rise.volume_ml, units)} in each bottle from ${day}, ${total} a day.`;
}

/** Such as `Thu`, which is `next Thu` on a Thursday. The screen may stay open until the day itself. */
function riseDayText(day_number: number, today: number): string {
  if (day_number === today) return 'today';
  return `${day_number - today === 7 ? 'next ' : ''}${weekdayName(day_number)}`;
}

/** Such as `The first time, each bottle goes from 90 ml to 94 ml.` */
export function firstRiseText(
  draft: ScheduleDraft,
  units: DisplayUnits,
  offsetAt: OffsetAt,
): string | undefined {
  // Whatever the days are, which may not be chosen yet, and paused or not.
  const rise = nextRise({ ...draft, step_weekdays: [...WEEKDAYS] }, offsetAt);
  if (draft.volume_ml === undefined || rise === undefined || rise === 'none') return undefined;
  const [from, to] = [draft.volume_ml, rise.volume_ml].map((ml) => volumeText(ml, units));
  return `The first time, each bottle goes from ${from} to ${to}.`;
}
