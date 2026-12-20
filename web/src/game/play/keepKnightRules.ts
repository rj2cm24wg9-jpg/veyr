export const ARMOURY_CAPTAIN_PROPOSAL = {
  key: "kk1",
  phaseTwoAt: 0.5,
  sweep: { tell: 1.1, color: 0x65c6ff },
} as const;

export function selectCaptainAttack<T extends { name: string }>(
  attack: T | null, phaseTwoSweep: T, key: string, hp: number, maxHp: number,
): T | null {
  return key === ARMOURY_CAPTAIN_PROPOSAL.key && attack?.name === "sweep"
    && hp <= maxHp * ARMOURY_CAPTAIN_PROPOSAL.phaseTwoAt ? phaseTwoSweep : attack;
}
