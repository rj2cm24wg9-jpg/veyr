export const SLOT3_SWEEP = { length: 5.8, halfWidth: 1.45, tell: 1.1, damage: 22 } as const;
export const SLOT3_RUPTURE = { radius: 2.4, tell: 1.6, damage: 25 } as const;

export function slot3SweepHits(dx: number, dz: number, yaw: number) {
  const sx = Math.sin(yaw), sz = Math.cos(yaw);
  const forward = dx * sx + dz * sz;
  return forward >= 0 && forward <= SLOT3_SWEEP.length && Math.abs(dx * sz - dz * sx) <= SLOT3_SWEEP.halfWidth;
}

export function slot3Orders(hp: number, max: number, party: number) {
  const f = hp / max;
  const phase = f <= 0.32 ? 3 : f <= 0.66 ? 2 : 1;
  const enrage = f <= 0.15;
  return { phase, enrage, rest: enrage ? 0.55 : phase === 3 ? 0.9 : 1.25, adds: party >= 3 ? 2 : 1 };
}
