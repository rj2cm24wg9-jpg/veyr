/**
 * Visible HUD helper – wire-ready.
 * Formats a human-readable rope label from a coil count.
 */

/**
 * Return a display-ready rope label.
 * The coil count is floored before formatting.
 */
export function ropeLabel(coils: number): string {
  const n = Math.floor(coils);

  if (n <= 0) {
    return "No rope";
  }

  if (n === 1) {
    return "1 coil of rope";
  }

  return `${n} coils of rope`;
}
