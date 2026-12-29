import { z } from 'zod';

/** How far back the use of the stash is averaged. */
export const STASH_USE_DAYS = 7;

/** `GET /api/stash` */
export const stashSchema = z.object({
  /**
   * What was frozen less what came out of the freezer. Below zero when more was marked from the
   * freezer than was recorded going in, as with milk frozen before the household logged any.
   */
  volume_ml: z.int(),
  /** What came out of the freezer in the last `STASH_USE_DAYS` days. */
  used_volume_ml: z.int().nonnegative(),
  /** Whether the first bottle from the freezer was at least that many days ago. */
  has_enough_history: z.boolean(),
});

export type Stash = z.infer<typeof stashSchema>;

/**
 * How many days the stash lasts at the average use of the last days, not rounded. Nothing when that
 * cannot be said: too little history, no use to go by, or a stash below zero.
 */
export function stashDaysLeft({
  volume_ml,
  used_volume_ml,
  has_enough_history,
}: Stash): number | undefined {
  if (!has_enough_history || used_volume_ml === 0 || volume_ml < 0) return undefined;
  return (volume_ml * STASH_USE_DAYS) / used_volume_ml;
}
