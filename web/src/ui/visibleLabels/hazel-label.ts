/**
 * Visible HUD helper for hazel counts, wire-ready.
 */

/**
 * Return a human-readable label for the given hazel count.
 * The count is floored before formatting.
 */
export function hazelLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No hazels";
  }

  if (n === 1) {
    return "1 hazel";
  }

  return `${n} hazels`;
}
