/**
 * Visible HUD helper – season label, wire-ready.
 * Maps a numeric index to a season name via modulo-4 wrapping,
 * handling negative values correctly.
 */

const SEASONS: readonly string[] = [
  "Spring",
  "Summer",
  "Autumn",
  "Winter",
];

export function seasonLabel(index: number): string {
  const wrapped = ((index % 4) + 4) % 4;
  return SEASONS[wrapped];
}
