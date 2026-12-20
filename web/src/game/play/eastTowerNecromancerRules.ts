export const EAST_TOWER_NECROMANCER_KEY = "wn1";

export const EAST_TOWER_PYRE = {
  name: "cinder-pyre", range: 12, min: 3, tell: 1.4, active: 0.3, recover: 1.15,
  shape: 0, size: 3.8, dmg: 36, lunge: 0, knock: 1.8, tellPose: "cast", hitPose: "cast",
  ground: true, target: true, color: 0xff9955, cooldown: 2.2,
} as const;

export function eastTowerAttackAllowed(key: string, name: string, hpFraction: number): boolean {
  const enraged = key === EAST_TOWER_NECROMANCER_KEY && hpFraction <= 0.5;
  if (name === EAST_TOWER_PYRE.name) return enraged;
  if (name === "soulfire") return !enraged;
  return true;
}

export function insideEastTowerPyre(distance: number): boolean {
  return distance < EAST_TOWER_PYRE.size;
}
