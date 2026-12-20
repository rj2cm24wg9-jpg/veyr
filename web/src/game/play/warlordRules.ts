export const WARLORD_SWEEP = {
  name: "iron-sweep", range: 3.4, tell: 1.4, active: 0.32, recover: 1.5,
  shape: 0, size: 3.7, dmg: 30, lunge: 0, knock: 3, cooldown: 2.4,
  tellPose: "charge", hitPose: "heavy", color: 0xd9b14c,
} as const;

export function warlordAttackAllowed(name: string, hpFraction: number): boolean {
  if (name === WARLORD_SWEEP.name) return hpFraction <= 0.5;
  if (name === "slam") return hpFraction > 0.5;
  return true;
}

export function insideWarlordSweep(distance: number): boolean {
  return distance < WARLORD_SWEEP.size;
}
