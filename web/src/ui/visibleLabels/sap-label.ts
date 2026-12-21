/**
 * Visible HUD helper – sap label, wire-ready.
 *
 * Formats a floored vial count into a human-readable sap string
 * for display in the visible labels layer.
 */

export function sapLabel(vials: number): string {
  const count = Math.floor(vials);

  if (count <= 0) {
    return "No sap";
  }

  if (count === 1) {
    return "1 vial of sap";
  }

  return `${count} vials of sap`;
}
