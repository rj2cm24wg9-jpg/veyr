export const MUDSTEP = {
  hp: 175, min: 4, range: 7.5, offset: 2.4, radius: 1.45, tell: 1.9,
  recover: 0.85, deniedRecover: 2.2, color: 0x82eaba,
} as const;

export function isMudstep(flag: string | null, solo: boolean, key: string, kind: string, zone: string): boolean {
  return flag === "1" && solo && key === "md5" && kind === "drowned" && zone === "mire";
}

type Point = { x: number; z: number };

export function mudstepLanding(from: Point, target: Point): Point {
  const dx = target.x - from.x;
  const dz = target.z - from.z;
  const d = Math.hypot(dx, dz) || 1;
  return { x: target.x + dx / d * MUDSTEP.offset, z: target.z + dz / d * MUDSTEP.offset };
}

export function mudstepOccupied(landing: Point, player: Point): boolean {
  return Math.hypot(player.x - landing.x, player.z - landing.z) <= MUDSTEP.radius;
}
