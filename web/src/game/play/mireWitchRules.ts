export const WITCH_POOL = {
  name: "mire-pool", range: 11, min: 2.8, tell: 1.45, active: 0.42, recover: 1.15,
  shape: 0, size: 2.9, dmg: 26, lunge: 0, knock: 1.5, tellPose: "cast", hitPose: "cast",
  ground: true, target: true, color: 0x60c6bb, cooldown: 2.4,
} as const;

export function witchAttackAllowed(name: string, hpFraction: number): boolean {
  if (name === WITCH_POOL.name) return hpFraction <= 0.5;
  if (name === "hex") return hpFraction > 0.5;
  return true;
}

export function inWitchCircle(dx: number, dz: number, radius: number): boolean {
  return dx * dx + dz * dz <= radius * radius;
}
