/**
 * Visible HUD helper for regeneration rate labels.
 * Wire-ready: formats a per-second HP value into a human-readable string.
 */

/**
 * Return a display label describing the given HP regeneration rate.
 *
 * @param perSecond - HP change per second (positive, negative, or zero).
 * @returns A formatted regeneration label string.
 */
export function regenLabel(perSecond: number): string {
  if (perSecond === 0) {
    return "No regeneration";
  }

  if (perSecond > 0) {
    return `Regenerates ${perSecond} HP/s`;
  }

  return `Losing ${Math.abs(perSecond)} HP/s`;
}
