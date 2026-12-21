/**
 * Visible HUD helper – charcoal label, wire-ready.
 * Formats a human-readable charcoal quantity string
 * for the visible labels overlay.
 */

export function charcoalLabel(lumps: number): string {
  const count = Math.floor(lumps);

  if (count <= 0) {
    return "No charcoal";
  }

  if (count === 1) {
    return "1 lump of charcoal";
  }

  return `${count} lumps of charcoal`;
}
