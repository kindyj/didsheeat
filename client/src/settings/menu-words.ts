import type { Baby, Household } from '@didsheeat/shared';

import type { ThemeName } from '@/theme';
import { UNIT_NAMES, type DisplayUnits } from '@/units';

const THEME_WORDS: Record<ThemeName, string> = { dark: 'Dark', light: 'Light' };
const WEIGHT_UNIT_NAMES: Record<DisplayUnits, string> = { metric: 'kg', us: 'lb' };

/** Names longer than this together would take a second line on a phone. */
const LONGEST_NAMES = 34;

interface DeviceChoices {
  theme_name: ThemeName;
  volume_units: DisplayUnits;
  weigh_in_units: DisplayUnits;
}

/** Such as `Dark, ml and kg`. */
export function deviceWords({ theme_name, volume_units, weigh_in_units }: DeviceChoices): string {
  const units = `${UNIT_NAMES[volume_units]} and ${WEIGHT_UNIT_NAMES[weigh_in_units]}`;
  return `${THEME_WORDS[theme_name]}, ${units}`;
}

/** The names of one baby or two, and how many there are when that would take more room. */
export function babiesWords(babies: Baby[]): string {
  if (babies.length === 0) return 'No baby yet';
  const names = babies.map(({ name }) => name).join(' and ');
  if (babies.length <= 2 && names.length <= LONGEST_NAMES) return names;
  return babies.length === 1 ? '1 baby' : `${babies.length} babies`;
}

export function householdWords(household: Household): string {
  const { caregivers, owner_caregiver_id, signed_in_caregiver_id } = household;
  if (caregivers.length === 1) return 'Only you';
  const is_owner = owner_caregiver_id === signed_in_caregiver_id;
  return `${caregivers.length} people, and you are ${is_owner ? '' : 'not '}the owner`;
}

/**
 * What there is to do about the account. Only somebody who may leave can also delete the account
 * without a change for others or for the babies.
 */
export function accountWords(household: Household | undefined): string {
  if (!household) return 'Sign out, and more about your account';
  const { caregivers, owner_caregiver_id, signed_in_caregiver_id } = household;
  if (caregivers.length === 1) return 'Sign out, or delete your account';
  if (owner_caregiver_id === signed_in_caregiver_id) return 'Sign out, and how to leave or delete';
  return 'Affects only you: sign out, leave, delete';
}

export function signedInEmail(household: Household): string | undefined {
  const { caregivers, signed_in_caregiver_id } = household;
  return caregivers.find(({ id }) => id === signed_in_caregiver_id)?.email;
}
