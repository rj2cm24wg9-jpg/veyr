/**
 * Visible text for one survey-legend entry.
 * The glyph and the short name never said how many marks of that kind
 * are on the chart. The count is always printed, including one, so a
 * lone shop reads "Shop · 1" and the total is not left off the chart.
 * A negative or non-finite count reads as zero. A fraction keeps its
 * whole part.
 */
export function mapLegendCount(label: string, count: number): string {
  const n = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  return `${label} · ${n}`;
}
