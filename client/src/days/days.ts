const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = [
  ...['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'],
  ...['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
];

/** Minutes ahead of UTC on this device at an instant: the clock port's `utcOffsetMinsAt`. */
export type OffsetAt = (at_ms: number) => number;

/** What a clock on the wall shows at an instant, as if it were in UTC. */
function wallMs(at_ms: number, offsetAt: OffsetAt): number {
  return at_ms + offsetAt(at_ms) * MINUTE_MS;
}

/** The caregiver's day an instant falls on, counted from 1 January 1970. */
export function dayOf(at_ms: number, offsetAt: OffsetAt): number {
  return Math.floor(wallMs(at_ms, offsetAt) / DAY_MS);
}

/** Minutes since local midnight, as a clock on the wall shows them. */
export function minuteOfDay(at_ms: number, offsetAt: OffsetAt): number {
  return Math.floor(wallMs(at_ms, offsetAt) / MINUTE_MS) - dayOf(at_ms, offsetAt) * 24 * 60;
}

/** The instant at which a clock on the wall shows that minute of that day. */
export function instantOf(day_number: number, minute: number, offsetAt: OffsetAt): number {
  const wall_ms = day_number * DAY_MS + minute * MINUTE_MS;
  // The offset depends on the instant being looked for, so it is looked up again near the answer.
  const near_ms = wall_ms - offsetAt(wall_ms) * MINUTE_MS;
  return wall_ms - offsetAt(near_ms) * MINUTE_MS;
}

/** From the first instant of a day up to, not including, the first of the next. */
export function dayRange(day_number: number, offsetAt: OffsetAt) {
  return {
    from_ms: instantOf(day_number, 0, offsetAt),
    until_ms: instantOf(day_number + 1, 0, offsetAt),
  };
}

export function dayName(day_number: number, today: number): string {
  if (day_number === today) return 'Today';
  if (day_number === today - 1) return 'Yesterday';
  const date = new Date(day_number * DAY_MS);
  return `${weekdayName(day_number)}, ${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}`;
}

/** Such as `Fri`. */
export function weekdayName(day_number: number): string {
  return WEEKDAYS[new Date(day_number * DAY_MS).getUTCDay()] ?? '';
}

/** The time of day, such as `3:05 am`. */
export function clockText(at_ms: number, offsetAt: OffsetAt): string {
  const minute = minuteOfDay(at_ms, offsetAt);
  const hour = Math.floor(minute / 60);
  const minutes = String(minute % 60).padStart(2, '0');
  return `${hour % 12 || 12}:${minutes} ${hour < 12 ? 'am' : 'pm'}`;
}
