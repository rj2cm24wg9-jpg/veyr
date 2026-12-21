/**
 * Visible HUD helper, wire-ready.
 * Formats a human-readable hotbar slot label.
 */

/**
 * Return a display label for the currently selected hotbar slot.
 * Both values are floored. Total is forced to at least 1,
 * and selected is clamped into the range [1, total].
 */
export function hotbarLabel(selected: number, total: number): string {
  total = Math.max(1, Math.floor(total));
  selected = Math.floor(selected);
  selected = Math.max(1, Math.min(selected, total));
  return `Slot ${selected} of ${total}`;
}
