export const PALL_CURTAIN = {
  name: "pall-curtain", range: 12, min: 3, tell: 1.4, active: 0.24, recover: 0.95,
  shape: 2, size: 6, width: 0.95, dmg: 36, lunge: 0, knock: 1.8,
  tellPose: "cast", hitPose: "cast", color: 0x82aaff, cooldown: 2.4,
} as const;

export const isNortheastTower = (kind: string, key: string) => kind === "necromancer" && key === "wn3";

export function northeastTowerAttackAllowed(kind: string, key: string, attack: string, hpFraction: number): boolean {
  const phaseTwo = isNortheastTower(kind, key) && hpFraction <= 0.5;
  return attack === PALL_CURTAIN.name ? phaseTwo : attack !== "soulfire" || !phaseTwo;
}

export function pallCurtainFootprint(x: number, z: number, facing: number) {
  const yaw = facing + Math.PI / 2;
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const { size, width } = PALL_CURTAIN;
  x += Math.sin(facing) * 6 - fx * size / 2;
  z += Math.cos(facing) * 6 - fz * size / 2;
  return { x, z, yaw, size, width };
}

export function insidePallCurtain(footprint: ReturnType<typeof pallCurtainFootprint>, x: number, z: number): boolean {
  const { yaw, size, width } = footprint;
  const dx = x - footprint.x;
  const dz = z - footprint.z;
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const along = dx * fx + dz * fz;
  const across = dz * fx - dx * fz;
  return along >= 0 && along <= size && Math.abs(across) <= width;
}
