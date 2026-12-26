/**
 * Visible and spoken text for the zone loading meter.
 * A determinate fraction becomes one whole percent, shared by the readout and
 * aria-valuetext. Boot and travel have no number yet, so they stay "Loading…"
 * and say nothing extra.
 */
export function loadingMeter(
  progress: number | undefined,
  indeterminate?: boolean,
): { text: string; valueText?: string } {
  if (indeterminate || progress === undefined) return { text: "Loading…" };
  const n = Math.round(progress * 100);
  return { text: `${n}%`, valueText: `${n} percent` };
}
