export const TWIN_SEALS = {
  name: "twin-seals", range: 12, min: 3, tell: 1.4, active: 0.24, recover: 0.95,
  shape: 0, size: 1.65, dmg: 36, lunge: 0, knock: 1.8,
  tellPose: "cast", hitPose: "cast", color: 0xf4a65f, cooldown: 2.4,
} as const;

export const isWestTower = (kind: string, key: string) => kind === "necromancer" && key === "wn2";

export function westTowerAttackAllowed(kind: string, key: string, attack: string, hpFraction: number): boolean {
  const phaseTwo = isWestTower(kind, key) && hpFraction <= 0.5;
  return attack === TWIN_SEALS.name ? phaseTwo : attack !== "soulfire" || !phaseTwo;
}

export function twinSealsFootprint(x: number, z: number, yaw: number) {
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  return [5.5, 10.5].map((distance) => ({
    x: x + fx * distance, z: z + fz * distance, radius: TWIN_SEALS.size,
  }));
}

export function insideTwinSeals(footprint: ReturnType<typeof twinSealsFootprint>, x: number, z: number): boolean {
  return footprint.some((seal) => Math.hypot(x - seal.x, z - seal.z) <= seal.radius);
}
