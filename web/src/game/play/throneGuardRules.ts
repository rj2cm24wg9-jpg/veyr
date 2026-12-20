export const THRONE_GUARD_PROPOSAL = {
  key: "kk4",
  phaseTwoAt: 0.5,
  cleave: { tell: 1.2, color: 0xffd269 },
} as const;

export function selectThroneGuardAttack<T extends { name: string }>(
  attack: T | null, phaseTwoCleave: T, key: string, hp: number, maxHp: number,
): T | null {
  return key === THRONE_GUARD_PROPOSAL.key && attack?.name === "cleave"
    && hp <= maxHp * THRONE_GUARD_PROPOSAL.phaseTwoAt ? phaseTwoCleave : attack;
}
