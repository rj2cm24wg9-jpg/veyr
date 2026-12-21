/**
 * Visible HUD helper – well-water level label, wire-ready.
 *
 * Formats a human-readable string describing how much water
 * remains in the well, with the litre count floored to an integer.
 */

export function wellWaterLabel(litres: number): string {
  const floored = Math.floor(litres);

  if (floored <= 0) {
    return "Well dry";
  }

  if (floored === 1) {
    return "1 litre in well";
  }

  return `${floored} litres in well`;
}
