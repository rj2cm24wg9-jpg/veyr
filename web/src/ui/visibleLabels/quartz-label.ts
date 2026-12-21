/**
 * Visible HUD helper for quartz crystal counts, wire-ready.
 */

/**
 * Return a human-readable label for the given number of quartz crystals.
 * The input is floored to an integer before formatting.
 */
export function quartzLabel(crystals: number): string {
  const count = Math.floor(crystals);

  if (count <= 0) {
    return "No quartz";
  }

  if (count === 1) {
    return "1 quartz crystal";
  }

  return `${count} quartz crystals`;
}
