export const CONFESSOR_VERDICT = {
  name: "verdict", range: 13, min: 3, tell: 1.45, active: 0.35, recover: 1.25,
  shape: 2, size: 13, width: 1.4, dmg: 46, lunge: 0, knock: 2.2,
  tellPose: "cast", hitPose: "cast", color: 0xf2acdc, cooldown: 2.6,
} as const;

export function confessorAttackAllowed(name: string, hpFraction: number): boolean {
  if (name === CONFESSOR_VERDICT.name) return hpFraction <= 0.5;
  if (name === "absolution") return hpFraction > 0.5;
  return true;
}

export function insideConfessorVerdict(along: number, side: number): boolean {
  return along >= 0 && along < CONFESSOR_VERDICT.size && Math.abs(side) < CONFESSOR_VERDICT.width;
}
