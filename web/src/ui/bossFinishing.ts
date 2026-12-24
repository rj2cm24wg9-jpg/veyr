/** At or below this share of max health a living boss is nearly beaten. */
export const BOSS_FINISHING_FRACTION = 0.1;

/** HUD-only. A pool with no maximum is never finishing, and zero health is beaten, not nearly beaten. */
export function bossFinishing(hp: number, max: number): boolean {
  if (max <= 0 || hp <= 0) return false;
  return hp / max <= BOSS_FINISHING_FRACTION;
}
