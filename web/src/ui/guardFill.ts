/** The plaque draws a bar by width alone. For a riposte and for a blow you must dodge, that width is the time left, and the words beside it never say how much. A Mark's bar repeats the count already in the note, and a mistake draws no bar. */
const TIMED: Record<string, string> = {
  open: "Time left to strike",
  flee: "Time left to dodge",
};

/** Whole percent of a 0-to-1 bar, clamped. A bad reading is an empty bar. */
export function guardFillNow(fill: number): number {
  if (!Number.isFinite(fill)) return 0;
  return Math.round(Math.min(1, Math.max(0, fill)) * 100);
}

/**
 * Accessible meter for the guard bar, or null when the line already says the same thing.
 * `now` is the width as a percent. `value` is what a screen reader speaks instead of the bare number.
 */
export function guardFillMeter(tone: string, fill: number): { name: string; now: number; value: string } | null {
  const name = TIMED[tone];
  if (!name) return null;
  const now = guardFillNow(fill);
  return { name, now, value: `${now} percent` };
}
