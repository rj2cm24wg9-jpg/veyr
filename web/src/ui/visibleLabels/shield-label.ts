// Visible HUD helper, wire-ready.

/**
 * Return a human-readable shield label for the current shield value.
 * Values at or below zero report a broken shield; positive values are
 * rounded up to the nearest integer.
 */
export function shieldLabel(value: number): string {
  if (value <= 0) {
    return "Shield broken";
  }
  return `Shield ${Math.ceil(value)}`;
}
