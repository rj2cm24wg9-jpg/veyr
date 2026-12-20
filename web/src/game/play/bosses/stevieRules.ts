export const GRIDDLE_SWEEP = { length: 9, halfWidth: 1.55, tell: 0.95 } as const;
export const GRIDDLE_HEAT = { radius: 2.8, tell: 2.15, damage: 31 } as const;

export function griddleSweepHits(dx: number, dz: number, yaw: number) {
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const along = dx * fx + dz * fz;
  return along >= 0 && along <= GRIDDLE_SWEEP.length && Math.abs(dx * fz - dz * fx) <= GRIDDLE_SWEEP.halfWidth;
}

export function stevieOrders(phase: number, hp: number, max: number, party: number) {
  const enraged = phase === 3 && hp <= max * 0.18;
  return {
    enraged,
    sweepDamage: enraged ? 42 : 32,
    nextSweep: enraged ? 2.6 : phase === 3 ? 4 : 5.5,
    heat: phase === 3,
    crew: party >= 3 ? 2 : 1,
  };
}
