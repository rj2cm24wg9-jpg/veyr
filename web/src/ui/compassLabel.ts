/** Objective distance as the strip shows it: whole metres, hidden
 * at 3m or closer. The strip and its label share this so the
 * threshold and rounding cannot drift apart. */
export function compassDist(dist: number): string {
  return dist > 3 ? `${Math.round(dist)}m` : "";
}

/** Accessible name for the compass strip, which is otherwise visual
 * only. Bearing is relative to the camera: 0 ahead, positive renders
 * right of centre, ±π behind. */
export function compassLabel(bearing: number | null, dist: number): string {
  if (bearing === null) return "Compass";
  const where =
    Math.abs(bearing) < 0.35 ? "ahead"
    : Math.abs(bearing) > Math.PI - 0.35 ? "behind you"
    : bearing > 0 ? "to the right"
    : "to the left";
  const shown = compassDist(dist);
  return `Compass. Objective ${shown ? `${shown} ` : ""}${where}`;
}
