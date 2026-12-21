// visible HUD helper, wire-ready.

/** Format a stack count for display. Returns empty string for single/zero items. */
export function stackCountLabel(count: number): string {
  if (count <= 1) return '';
  return `x${Math.floor(count)}`;
}
