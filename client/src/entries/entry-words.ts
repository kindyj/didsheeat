const MINUTES_PER_DAY = 24 * 60;

export function agoText(at_ms: number, now_ms: number): string {
  const minutes = Math.floor((now_ms - at_ms) / 60_000);
  return minutes < 1 ? 'just now' : `${elapsedText(now_ms - at_ms)} ago`;
}

/** Such as `2 h 10 min`, or in days and hours from one day on. */
export function elapsedText(elapsed_ms: number): string {
  const minutes = Math.floor(elapsed_ms / 60_000);
  if (minutes < 1) return 'under a minute';
  if (minutes < MINUTES_PER_DAY) return hoursAndMinutes(minutes);
  const days = Math.floor(minutes / MINUTES_PER_DAY);
  const hours = Math.floor((minutes % MINUTES_PER_DAY) / 60);
  return `${days} ${days === 1 ? 'day' : 'days'}${hours ? ` ${hours} h` : ''}`;
}

/** What a running timer shows. */
export function stopwatchText(started_at_ms: number, now_ms: number): string {
  const seconds = Math.max(0, Math.floor((now_ms - started_at_ms) / 1000));
  const two = (part: number) => String(part).padStart(2, '0');
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return `${hours ? `${hours}:${two(minutes)}` : minutes}:${two(seconds % 60)}`;
}

export function durationText(duration_secs: number): string {
  const minutes = Math.round(duration_secs / 60);
  return minutes < 1 ? 'under a minute' : hoursAndMinutes(minutes);
}

/** The minutes typed, in seconds, or nothing when they are none or more than a day. */
export function readDuration(typed: string): number | undefined {
  const written = typed.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(written)) return undefined;
  const minutes = Number(written);
  return minutes > 0 && minutes <= MINUTES_PER_DAY ? Math.round(minutes * 60) : undefined;
}

function hoursAndMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const left_over = minutes % 60;
  return [hours && `${hours} h`, left_over && `${left_over} min`].filter(Boolean).join(' ');
}
