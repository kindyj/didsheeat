import type {
  Baby,
  BreastTimer,
  Diaper,
  Feeding,
  FeedingSchedule,
  Pumping,
  PumpingTimer,
  WeighIn,
} from '@didsheeat/shared';

import { OPENED_AT_MS } from './still-device';

export const BABY: Baby = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Testling',
  date_of_birth: null,
  due_date: null,
  sex: null,
  updated_at_ms: OPENED_AT_MS,
  is_deleted: false,
};

type BreastFeeding = Extract<Feeding, { method: 'breast' }>;
type BottleFeeding = Exclude<Feeding, BreastFeeding>;

const MADE = {
  occurred_at_ms: OPENED_AT_MS,
  utc_offset_mins: 0,
  note: null,
  updated_at_ms: OPENED_AT_MS,
  is_deleted: false,
  caregiver_id: null,
} as const;
const ABOUT_THE_BABY = { ...MADE, baby_id: BABY.id };
const NO_RECIPE = { recipe_milk_volume_ml: null, recipe_formula_scoops: null };

export function breastFeeding(changed: Partial<BreastFeeding>): BreastFeeding {
  return {
    ...ABOUT_THE_BABY,
    id: '22222222-2222-4222-8222-222222222222',
    ...NO_RECIPE,
    method: 'breast',
    side: 'left',
    duration_secs: 600,
    ...changed,
  };
}

export function bottleFeeding(changed: Partial<BottleFeeding>): BottleFeeding {
  return {
    ...ABOUT_THE_BABY,
    id: '33333333-3333-4333-8333-333333333333',
    ...NO_RECIPE,
    method: 'bottle',
    contents: 'formula',
    volume_ml: 118,
    is_from_freezer: false,
    ...changed,
  } as BottleFeeding;
}

export function breastTimer(changed: Partial<BreastTimer>): BreastTimer {
  return {
    id: '44444444-4444-4444-8444-444444444444',
    baby_id: BABY.id,
    side: 'left',
    started_at_ms: OPENED_AT_MS,
    utc_offset_mins: 0,
    updated_at_ms: OPENED_AT_MS,
    has_switched_side: false,
    ...changed,
  };
}

/** Set at the opening, on a Friday. */
export function feedingSchedule(changed: Partial<FeedingSchedule>): FeedingSchedule {
  return {
    baby_id: BABY.id,
    volume_ml: 100,
    step_volume_ml: 4,
    step_weekdays: ['monday', 'thursday'],
    maximum_volume_ml: null,
    is_paused: false,
    feedings_per_day: 8,
    set_at_ms: OPENED_AT_MS,
    utc_offset_mins: 0,
    updated_at_ms: OPENED_AT_MS,
    ...changed,
  };
}

export function diaper(changed: Partial<Diaper>): Diaper {
  return {
    ...ABOUT_THE_BABY,
    id: '77777777-7777-4777-8777-777777777777',
    is_wet: true,
    is_dirty: false,
    ...changed,
  };
}

/** One nobody has measured yet, as a stopped timer leaves it. */
export function pumping(changed: Partial<Pumping>): Pumping {
  return {
    ...MADE,
    id: '88888888-8888-4888-8888-888888888888',
    left_volume_ml: null,
    right_volume_ml: null,
    frozen_volume_ml: null,
    duration_secs: 900,
    ...changed,
  };
}

export function pumpingTimer(changed: Partial<PumpingTimer>): PumpingTimer {
  return {
    id: '99999999-9999-4999-8999-999999999999',
    started_at_ms: OPENED_AT_MS,
    utc_offset_mins: 0,
    updated_at_ms: OPENED_AT_MS,
    ...changed,
  };
}

export function weighIn(changed: Partial<WeighIn>): WeighIn {
  return {
    ...ABOUT_THE_BABY,
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    weight_grams: 3500,
    is_clothed: null,
    weight_percentile: null,
    is_age_corrected: false,
    ...changed,
  };
}
