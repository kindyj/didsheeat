/** Below this the amounts are given a row each, rather than letters set smaller still. */
const SMALLEST_SIDE_BY_SIDE = 2 / 3;

/** A browser measures in whole pixels, so an amount may be a little wider than it was said to be. */
const ROUNDING = 1;

interface Widths {
  /** The wider of the two amounts on one line, at its full size and the phone's own text size. */
  widest: number;
  /** What an amount has when the two are side by side, and when each has the row to itself. */
  half: number;
  whole: number;
}

export interface AmountFit {
  is_stacked: boolean;
  /** What the size of the letters of both is multiplied by, so that the larger stays the larger. */
  scale: number;
}

/** How two amounts are set so that each is whole, on one line. */
export function amountFit({ widest, half, whole }: Widths): AmountFit {
  const needed = widest + ROUNDING;
  const side_by_side = Math.min(1, half / needed);
  if (side_by_side >= SMALLEST_SIDE_BY_SIDE) return { is_stacked: false, scale: side_by_side };
  return { is_stacked: true, scale: Math.min(1, whole / needed) };
}
