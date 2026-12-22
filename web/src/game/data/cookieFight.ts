export const cookiePeck = { tell: 0.95, lockAt: 0.45, reach: 3.6, half: 0.8 } as const;
export const cookieBeam = { reach: 22, half: 0.95 } as const;

export function cookiePeckHits(x: number, z: number, yaw: number): boolean {
  const angle = Math.atan2(x, z) - yaw;
  return Math.hypot(x, z) < cookiePeck.reach && Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) < cookiePeck.half;
}

export function cookieBeamHits(x: number, z: number, yaw: number): boolean {
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const along = x * fx + z * fz;
  return along > 0 && along < cookieBeam.reach && Math.abs(-x * fz + z * fx) < cookieBeam.half;
}

export function cookieNextPhase(phase: number, hp: number, max: number): number {
  if (phase === 1 && hp < max * 0.66) return 2;
  if (phase === 2 && hp < max * 0.33) return 3;
  return phase;
}

export function cookieFinale(phase: number, hp: number, max: number) {
  const enrage = phase === 3 && hp <= max * 0.15;
  return { enrage, interval: enrage ? 2.8 : 4.2 };
}

export function cookieToyLimit(party: number): number {
  return party >= 2 ? 2 : 1;
}
