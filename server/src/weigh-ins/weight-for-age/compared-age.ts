const DAY_MS = 24 * 60 * 60 * 1000;

/** A baby is due at 40 weeks, and one born before 37 weeks is born early: more than 21 days before. */
const DAYS_FROM_37_WEEKS_TO_DUE = 21;

/**
 * A baby born early goes by corrected age until it is 24 months old by it, which WHO's tables count
 * as 731 days: docs/decisions/0013-weight-percentiles.md.
 */
const CORRECTED_BELOW_DAYS = 731;

interface WeighedOn {
  /** The day of the weigh-in where it was made, counted from 1 January 1970. */
  day_number: number;
  date_of_birth: string;
  due_date: string | null;
}

interface ComparedAge {
  age_days: number;
  /** Whether it is counted from the due date and not from the date of birth. */
  is_age_corrected: boolean;
}

/** The age a weight is compared at, or null for a baby born early and not yet due. */
export function comparedAge({
  day_number,
  date_of_birth,
  due_date,
}: WeighedOn): ComparedAge | null {
  const born_on = Date.parse(date_of_birth) / DAY_MS;
  const due_on = due_date === null ? born_on : Date.parse(due_date) / DAY_MS;
  const is_born_early = due_on - born_on > DAYS_FROM_37_WEEKS_TO_DUE;
  const corrected_days = day_number - due_on;
  if (!is_born_early || corrected_days >= CORRECTED_BELOW_DAYS) {
    return { age_days: day_number - born_on, is_age_corrected: false };
  }
  return corrected_days < 0 ? null : { age_days: corrected_days, is_age_corrected: true };
}
