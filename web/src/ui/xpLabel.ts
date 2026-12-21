/** HUD XP readout. At the level cap there is no next threshold (xpHi === xpLo), so show MAX, not "n/0". Progress clamps to the span like the fill, so xp below xpLo (stale save thresholds) or past xpHi never reads "-50/200" or "250/200" beside the bar. */
export function xpLabel(xp: number, xpLo: number, xpHi: number): { num: string; title: string } {
  if (xpHi <= xpLo) return { num: "MAX", title: "Level cap reached" };
  const span = xpHi - xpLo;
  const done = Math.max(0, Math.min(span, xp - xpLo));
  return { num: `${done}/${span}`, title: `${done} / ${span} XP` };
}

/** XP bar fill percent, clamped both ends like the vital bars. */
export function xpFill(xp: number, xpLo: number, xpHi: number): number {
  if (xpHi <= xpLo) return 100;
  return Math.max(0, Math.min(100, ((xp - xpLo) / (xpHi - xpLo)) * 100));
}
