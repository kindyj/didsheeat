/** The number typed, with a point or a comma, or nothing when it is not one. */
export function readNumber(typed: string): number | undefined {
  const written = typed.trim().replace(',', '.');
  return /^(\d+\.?\d*|\.\d+)$/.test(written) ? Number(written) : undefined;
}

export function shortNumber(amount: number, decimals: number): string {
  return String(Number(amount.toFixed(decimals)));
}
