/**
 * Visible text for one land chip on the survey chart.
 * Cave rows print a level. A land chip prints its name, or
 * "Not yet reached", together with the recommended level the chart
 * already carries for the map.
 * An unvisited land keeps its name hidden. The level still shows.
 * A blank visited name reads as not yet reached.
 * A level that is not a finite number stays off the chip.
 * A fraction keeps its nearest whole level. Below zero reads as 0.
 */
export function mapLandLabel(name: string, level: number, visited: boolean): string {
  const place = visited ? name.trim() : "";
  const title = place || "Not yet reached";
  if (!Number.isFinite(level)) return title;
  const n = Math.max(0, Math.round(level));
  return `${title} · Lv ${n}`;
}
