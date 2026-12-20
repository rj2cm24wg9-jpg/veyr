export const FINLAY_LUNGE = { length: 10, halfWidth: 1.2, lockAt: 0.5 } as const;
export const FINLAY_LEAP = { radius: 2.8, tell: 0.55, lockAt: 0.45 } as const;
export const FINLAY_RITE = { radius: 2.6, tell: 3.2 } as const;

export function finlayLungeHits(dx: number, dz: number, yaw: number, from: number, to: number): boolean {
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const along = dx * fx + dz * fz;
  return along >= from && along <= Math.min(FINLAY_LUNGE.length, to) &&
    Math.abs(dx * fz - dz * fx) < FINLAY_LUNGE.halfWidth;
}

export function finlayLungeLength(blocked: (distance: number) => boolean): number {
  for (let d = 0.25; d <= FINLAY_LUNGE.length; d += 0.25)
    if (blocked(d)) return d - 0.25;
  return FINLAY_LUNGE.length;
}

export function finlayOrders(phase: number, hp: number, max: number, party: number) {
  const nextPhase = phase === 1 && hp < max * 0.6 ? 2 : phase === 2 && hp < max * 0.25 ? 3 : phase;
  const enraged = phase === 3 && hp <= max * 0.15;
  return { nextPhase, enraged, riteAgain: enraged ? 20 : 45, guardCount: party >= 3 ? 2 : 1 };
}
