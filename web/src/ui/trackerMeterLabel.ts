/** A quest detail that ends in a count (" · 2/5") is progress. A place line is not. */
export type TrackerMeterLabel = {
  /** Count already done, never above max. */
  now: number;
  /** How many the objective asks for. */
  max: number;
  /** Hover title and aria-valuetext. The same words, so they cannot drift. */
  valueText: string;
};

const COUNT_AT_END = / · (\d+)\/(\d+)$/;

/**
 * Progress reading for an objective detail line.
 * The game appends " · now/max" for a kill, a delivery, or a gather.
 * Anything else (a place, an empty line, a count that is not at the end) is not a meter.
 * A max of 0 is not a meter. A count past the max is spoken as the max, so the value stays inside the bar.
 */
export function trackerMeterLabel(sub: string): TrackerMeterLabel | null {
  const found = COUNT_AT_END.exec(sub.trim());
  if (!found) return null;
  const max = Number(found[2]);
  if (max <= 0) return null;
  const now = Math.min(max, Number(found[1]));
  return { now, max, valueText: `${now} of ${max}` };
}
