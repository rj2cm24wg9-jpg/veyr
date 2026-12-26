/** HUD XP readout. At the level cap there is no next threshold (xpHi === xpLo), so show MAX, not "n/0". */
export function xpLabel(xp: number, xpLo: number, xpHi: number): { num: string; title: string } {
  if (xpHi <= xpLo) return { num: "MAX", title: "Level cap reached" };
  return { num: `${xp - xpLo}/${xpHi - xpLo}`, title: `${xp - xpLo} / ${xpHi - xpLo} XP` };
}

/** XP bar fill percent, clamped both ends like the vital bars. */
export function xpFill(xp: number, xpLo: number, xpHi: number): number {
  if (xpHi <= xpLo) return 100;
  return Math.max(0, Math.min(100, ((xp - xpLo) / (xpHi - xpLo)) * 100));
}

/** True from 90% of the way to the next level until the level lands. Full, and the cap (xpHi <= xpLo), are not near. */
export function xpNearLevel(xp: number, xpLo: number, xpHi: number): boolean {
  if (xpHi <= xpLo) return false;
  const fill = xpFill(xp, xpLo, xpHi);
  return fill >= 90 && fill < 100;
}
