/**
 * Visible HUD helper — candle count label, wire-ready.
 */

/**
 * Return a human-readable label for the given visible candle count.
 * The count is floored before evaluation.
 */
export function candleLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No candles";
  }

  if (n === 1) {
    return "1 candle";
  }

  return `${n} candles`;
}
