import type { Baby, BreastTimer, Feeding } from '@didsheeat/shared';

import { OPENED_AT_MS } from './still-device';

export const BABY: Baby = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Testling',
  date_of_birth: null,
  updated_at_ms: OPENED_AT_MS,
};

type BreastFeeding = Extract<Feeding, { method: 'breast' }>;
type BottleFeeding = Exclude<Feeding, BreastFeeding>;

const MADE = {
  baby_id: BABY.id,
  occurred_at_ms: OPENED_AT_MS,
  utc_offset_mins: 0,
  note: null,
  updated_at_ms: OPENED_AT_MS,
  is_deleted: false,
  caregiver_id: null,
} as const;

export function breastFeeding(changed: Partial<BreastFeeding>): BreastFeeding {
  return {
    ...MADE,
    id: '22222222-2222-4222-8222-222222222222',
    method: 'breast',
    side: 'left',
    duration_secs: 600,
    ...changed,
  };
}

export function bottleFeeding(changed: Partial<BottleFeeding>): BottleFeeding {
  return {
    ...MADE,
    id: '33333333-3333-4333-8333-333333333333',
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
