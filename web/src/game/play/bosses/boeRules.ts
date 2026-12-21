export const BOE_DEFENSE = {
  charge: "block",
  nip: "parry",
  pounce: "dodge",
  pulse: "dodge",
  dive: "dodge",
  stick: "dodge",
} as const;

export type BoeAttack = keyof typeof BOE_DEFENSE;

export function boePhase(phase: number, hp: number, max: number, betweenMoves: boolean) {
  if (!betweenMoves || max <= 0) return phase;
  if (phase === 1 && hp / max < 0.66) return 2;
  if (phase === 2 && hp / max < 0.33) return 3;
  return phase;
}

export const boeEnraged = (phase: number, hp: number, max: number) =>
  phase === 3 && max > 0 && hp / max <= 0.15;

export const boePackSize = (fighters: number) => fighters >= 3 ? 2 : 1;

// Match the danger circle to the hit test, including the descent after aim locks.
export const BOE_DIVE_RADIUS = 2.8;
export const boeDiveTracks = (progress: number) => progress < 0.4;
export const boeDiveHits = (dx: number, dz: number) => Math.hypot(dx, dz) < BOE_DIVE_RADIUS;
