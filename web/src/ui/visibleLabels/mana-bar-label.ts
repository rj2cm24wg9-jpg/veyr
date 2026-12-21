/**
 * Visible HUD helper – mana bar label and fraction, wire-ready.
 */

/** Clamp `v` into [`lo`, `hi`]. */
function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Return a display string like `"30 / 50"` for the mana bar.
 * Current is clamped to [0, max] and floored. If max <= 0 the result is `"0 / 0"`.
 */
export function manaBarLabel(current: number, max: number): string {
  if (max <= 0) return "0 / 0";
  const effective = Math.floor(clamp(current, 0, max));
  return `${effective} / ${max}`;
}

/**
 * Return the mana fraction clamped to [0, 1]. If max <= 0 the result is 0.
 */
export function manaFraction(current: number, max: number): number {
  if (max <= 0) return 0;
  return clamp(current / max, 0, 1);
}
