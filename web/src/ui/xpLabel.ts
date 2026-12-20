/** HUD XP readout. At the level cap there is no next threshold (xpHi === xpLo), so show MAX, not "n/0". */
export function xpLabel(xp: number, xpLo: number, xpHi: number): { num: string; title: string } {
  if (xpHi <= xpLo) return { num: "MAX", title: "Level cap reached" };
  return { num: `${xp - xpLo}/${xpHi - xpLo}`, title: `${xp - xpLo} / ${xpHi - xpLo} XP` };
}
