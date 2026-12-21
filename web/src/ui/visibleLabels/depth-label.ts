// Visible HUD helper, wire-ready.

/**
 * Return a human-readable depth label for the given altitude in metres.
 *
 * Rounds to the nearest integer. Zero (or values that round to zero)
 * are reported as "Surface"; negative values as "Nm below"; positive
 * values as "Nm above".
 */
export function depthLabel(metres: number): string {
  const rounded = Math.round(Math.abs(metres));
  if (rounded === 0) return "Surface";
  return metres < 0 ? `${rounded}m below` : `${rounded}m above`;
}
