/** Metres at which the objective card says Here instead of a count. */
export const TOY_HERE_M = 3;

/** Metres at which the card still calls the objective close. Past this it is a bare count again. */
export const TOY_CLOSE_M = 10;

/**
 * Distance on the objective card. Here at TOY_HERE_M or closer;
 * "<n> m, close" through TOY_CLOSE_M; otherwise "<n> m".
 * n stays Math.round, as the card printed before.
 * A negative or non-finite distance is not near.
 */
export function toyDistLabel(dist: number): string {
  const n = Math.round(dist);
  if (Number.isFinite(dist) && dist >= 0 && dist <= TOY_HERE_M) return "Here";
  if (Number.isFinite(dist) && dist >= 0 && dist <= TOY_CLOSE_M) return `${n} m, close`;
  return `${n} m`;
}
