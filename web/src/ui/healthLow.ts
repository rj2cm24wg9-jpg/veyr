/** Below this share of max health the HP bar reads as low. The vignette uses the same line (hp / maxHp < 0.3). Zero health is down, not low. */
export const HEALTH_LOW_FRACTION = 0.3;

/** HUD-only. A pool with no maximum is never low, and zero health is down, not low. */
export function healthLow(v: number, max: number): boolean {
  if (max <= 0 || v <= 0) return false;
  return v / max < HEALTH_LOW_FRACTION;
}
