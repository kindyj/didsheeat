import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import type {
  BabyWrite,
  BreastTimerWrite,
  DiaperWrite,
  FeedingScheduleWrite,
  FeedingWrite,
  FortifiedRecipeWrite,
  PumpingTimerWrite,
  PumpingWrite,
  WeighInWrite,
} from '@didsheeat/shared';

import type { TestCaregiver } from './caregivers.ts';
import { TEST_NOW } from './test-server.ts';

export const TEST_NOW_MS = new Date(TEST_NOW).getTime();

export const TEST_BABY: BabyWrite = {
  name: 'Test Baby',
  date_of_birth: '2026-01-01',
  due_date: '2026-01-01',
  sex: 'female',
  updated_at_ms: TEST_NOW_MS,
};

/** Adds a baby to the caregiver's household, and returns its id. */
export async function addBaby(caregiver: TestCaregiver, id: string = randomUUID()) {
  const response = await caregiver.api('PUT', `/babies/${id}`, TEST_BABY);
  assert.equal(response.status, 200);
  return id;
}

export function breastFeeding(baby_id: string, updated_at_ms = TEST_NOW_MS): FeedingWrite {
  return {
    baby_id,
    occurred_at_ms: TEST_NOW_MS,
    utc_offset_mins: -300,
    note: 'a breast note',
    updated_at_ms,
    method: 'breast',
    side: 'left',
    duration_secs: 600,
  };
}

export function bottleFeeding(baby_id: string, updated_at_ms = TEST_NOW_MS): FeedingWrite {
  return {
    baby_id,
    occurred_at_ms: TEST_NOW_MS,
    utc_offset_mins: -300,
    note: 'a bottle note',
    updated_at_ms,
    method: 'bottle',
    contents: 'fortified_breast_milk',
    volume_ml: 90,
    is_from_freezer: true,
  };
}

export function breastTimer(baby_id: string): BreastTimerWrite {
  return {
    baby_id,
    side: 'left',
    started_at_ms: TEST_NOW_MS,
    utc_offset_mins: -300,
    updated_at_ms: TEST_NOW_MS,
  };
}

export function feedingSchedule(updated_at_ms = TEST_NOW_MS): FeedingScheduleWrite {
  return {
    volume_ml: 100,
    step_volume_ml: 4,
    step_weekdays: ['monday', 'thursday'],
    maximum_volume_ml: 150,
    is_paused: false,
    feedings_per_day: 8,
    set_at_ms: TEST_NOW_MS,
    utc_offset_mins: -300,
    updated_at_ms,
  };
}

export function fortifiedRecipe(updated_at_ms = TEST_NOW_MS): FortifiedRecipeWrite {
  return { milk_volume_ml: 120, formula_scoops: 3, updated_at_ms };
}

export function wetDiaper(baby_id: string, updated_at_ms = TEST_NOW_MS): DiaperWrite {
  return {
    baby_id,
    occurred_at_ms: TEST_NOW_MS,
    utc_offset_mins: -300,
    note: 'a diaper note',
    updated_at_ms,
    is_wet: true,
    is_dirty: false,
  };
}

export function weighIn(baby_id: string, updated_at_ms = TEST_NOW_MS): WeighInWrite {
  return {
    baby_id,
    occurred_at_ms: TEST_NOW_MS,
    utc_offset_mins: -300,
    note: 'a weigh-in note',
    updated_at_ms,
    weight_grams: 4200,
    is_clothed: true,
  };
}

export function partlyFrozenPumping(updated_at_ms = TEST_NOW_MS): PumpingWrite {
  return {
    occurred_at_ms: TEST_NOW_MS,
    utc_offset_mins: -300,
    note: 'a pumping note',
    updated_at_ms,
    left_volume_ml: 80,
    right_volume_ml: 70,
    frozen_volume_ml: 100,
    duration_secs: 1200,
  };
}

export function pumpingTimer(): PumpingTimerWrite {
  return { started_at_ms: TEST_NOW_MS, utc_offset_mins: -300, updated_at_ms: TEST_NOW_MS };
}
