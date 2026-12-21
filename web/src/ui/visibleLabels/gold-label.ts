/** Visible HUD helper – wire-ready gold label with thousands separators. */

/** Format a gold amount for on-screen display. Negatives clamp to 0; decimals are floored. */
export function goldLabel(amount: number): string {
  const clamped = Math.max(0, Math.floor(amount));
  return `${clamped.toLocaleString("en-US")} gold`;
}
