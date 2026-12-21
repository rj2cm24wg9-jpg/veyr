/**
 * Visible HUD helper for pack inventory slots display, wire-ready.
 *
 * Returns a human-readable label showing how many inventory slots
 * are used out of the total available capacity.
 */

export function inventorySlotsLabel(used: number, total: number): string {
  if (total <= 0 || used >= total) {
    return "Pack full";
  }

  return `Pack ${Math.floor(used)}/${Math.floor(total)}`;
}
