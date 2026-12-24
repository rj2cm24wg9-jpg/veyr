/** Metres at which the compass objective reads as near. The diamond looked the same at 200 m and at 5 m. */
export const COMPASS_NEAR_M = 10;

/** True when a bearing is on the compass and the objective is within COMPASS_NEAR_M metres. No bearing is not near, even at distance 0. */
export function compassNear(bearing: number | null, dist: number): boolean {
  return bearing !== null && dist >= 0 && dist <= COMPASS_NEAR_M;
}
