export const CAVE_SNAP = {
  name: "cave-snap", range: 2.2, tell: 1.2, active: 0.22, recover: 1.0,
  shape: 1, size: 2.8, half: 0.8, dmg: 22, lunge: 0, knock: 1.8,
  tellPose: "crouch", hitPose: "bite", color: 0x65ded9, cooldown: 1.8,
} as const;

export function deepWolfAttackAllowed(kind: string, key: string, attack: string, hpFraction: number): boolean {
  const cornered = kind === "blackwolf" && key === "mn3" && hpFraction <= 0.5;
  if (attack === CAVE_SNAP.name) return cornered;
  if (attack === "rend") return !cornered;
  return true;
}

export function insideCaveSnap(distance: number, angle: number): boolean {
  return distance <= CAVE_SNAP.size && Math.abs(angle) <= CAVE_SNAP.half;
}

// The cone decal's forward UV points along local -Z; attacks face +Z.
export function caveSnapWarningYaw(yaw: number): number {
  return yaw + Math.PI;
}
