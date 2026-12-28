import type { Diaper } from '@didsheeat/shared';

/** Decided by the owner: more than this since the last wet diaper is flagged. */
const LONGEST_UNFLAGGED_MS = 6 * 60 * 60 * 1000;

/** The last wet one among diapers, the earliest first. One that was both counts. */
export function lastWet(diapers: Diaper[]): Diaper | undefined {
  return diapers.findLast(({ is_wet }) => is_wet);
}

/** The last dirty one, by the same rule. */
export function lastDirty(diapers: Diaper[]): Diaper | undefined {
  return diapers.findLast(({ is_dirty }) => is_dirty);
}

/**
 * Whether it has been too long since a wet diaper. With none among those read it goes by how long
 * diapers have been logged, so that a household that has just begun, or logs none, is not flagged.
 */
export function hasWetFlag(diapers: Diaper[], now_ms: number): boolean {
  const since = lastWet(diapers) ?? diapers[0];
  return since !== undefined && now_ms - since.occurred_at_ms > LONGEST_UNFLAGGED_MS;
}
