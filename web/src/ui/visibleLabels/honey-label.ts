/**
 * honey-label.ts — visible HUD helper, wire-ready.
 * Formats a honey-jar count into a human-readable label
 * for on-screen display.
 */

/**
 * Return a visible honey label for the given jar count.
 * The count is floored before formatting.
 */
export function honeyLabel(jars: number): string {
  const count = Math.floor(jars);

  if (count <= 0) {
    return "No honey";
  }

  if (count === 1) {
    return "1 jar of honey";
  }

  return `${count} jars of honey`;
}
