/** Accessible name for the compass strip, which is otherwise visual
 * only. Bearing is relative to the camera: 0 ahead, positive renders
 * right of centre, ±π behind. The strip hides the distance at 3m or
 * closer, so the label does too. */
export function compassLabel(bearing: number | null, dist: number): string {
  if (bearing === null) return "Compass";
  const where =
    Math.abs(bearing) < 0.35 ? "ahead"
    : Math.abs(bearing) > Math.PI - 0.35 ? "behind you"
    : bearing > 0 ? "to the right"
    : "to the left";
  return `Compass. Objective ${dist > 3 ? `${Math.round(dist)}m ` : ""}${where}`;
}
