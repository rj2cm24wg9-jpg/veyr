// Visible HUD helper – repair cost label, wire-ready.

/**
 * Returns a human-readable repair-cost string for the HUD.
 * Costs <= 0 need no repair; positive costs are rounded up to the nearest integer.
 */
export function repairCostLabel(cost: number): string {
  if (cost <= 0) {
    return "No repair needed";
  }
  return `Repair: ${Math.ceil(cost)} gold`;
}
