const DAY_MS = 24 * 60 * 60 * 1000;

/** A baby is due at 40 weeks, and one born before 37 weeks is born early: more than 21 days before. */
const DAYS_FROM_37_WEEKS_TO_DUE = 21;

/**
 * How long after its birth the weight of a baby born early is compared by corrected age. The guidance
 * read agrees on the correction up to a year and no further, so from then on such a baby has no
 * percentile: docs/decisions/0013-weight-percentiles.md.
 */
const CORRECTED_FOR_DAYS = 365;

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

/** The age a weight is compared at, or null when a baby born early has none to be compared at. */
export function comparedAge({
  day_number,
  date_of_birth,
  due_date,
}: WeighedOn): ComparedAge | null {
  const born_on = Date.parse(date_of_birth) / DAY_MS;
  const due_on = due_date === null ? born_on : Date.parse(due_date) / DAY_MS;
  if (due_on - born_on <= DAYS_FROM_37_WEEKS_TO_DUE) {
    return { age_days: day_number - born_on, is_age_corrected: false };
  }
  if (day_number < due_on || day_number - born_on >= CORRECTED_FOR_DAYS) return null;
  return { age_days: day_number - due_on, is_age_corrected: true };
}
