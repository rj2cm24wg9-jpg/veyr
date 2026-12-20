export const WATCH_LINE = {
  name: "watch-line", range: 3.6, tell: 1.45, active: 0.3, recover: 1.2,
  shape: 2, size: 4.4, width: 1, dmg: 42, lunge: 0, knock: 3.2,
  tellPose: "charge", hitPose: "heavy", color: 0x72d9ff, cooldown: 2,
} as const;

export function watchPartnerKey(kind: string, key: string): string | undefined {
  if (kind !== "undead_knight") return undefined;
  return key === "wk1" ? "wk2" : key === "wk2" ? "wk1" : undefined;
}

export function watchAttackAllowed(partnerKey: string | undefined, attack: string, hpFraction: number, partnerHpFraction = 1): boolean {
  const alerted = !!partnerKey && (hpFraction <= 0.5 || partnerHpFraction <= 0.5);
  if (attack === WATCH_LINE.name) return alerted;
  if (attack === "cleave") return !alerted;
  return true;
}

export function insideWatchLine(along: number, side: number): boolean {
  return along >= 0 && along < WATCH_LINE.size && Math.abs(side) < WATCH_LINE.width;
}
