/**
 * glass-label.ts — visible HUD helper, wire-ready.
 * Produces a human-readable label for a count of glass panes.
 */

/**
 * Return a display label for the given number of glass panes.
 * The value is floored before evaluation.
 */
export function glassLabel(panes: number): string {
  const count = Math.floor(panes);

  if (count <= 0) {
    return "No glass";
  }

  if (count === 1) {
    return "1 pane of glass";
  }

  return `${count} panes of glass`;
}
