// Visible HUD helper, wire-ready.
// Returns a human-readable moon phase label for the given phase index.

const PHASES: readonly string[] = [
  "New moon",
  "Waxing crescent",
  "First quarter",
  "Waxing gibbous",
  "Full moon",
  "Waning gibbous",
  "Last quarter",
  "Waning crescent",
] as const;

export function moonPhaseLabel(index: number): string {
  return PHASES[((index % 8) + 8) % 8];
}
