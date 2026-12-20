export const SOUTHWEST_MIRE_CAIMAN_PROPOSAL = {
  key: "mc4",
  phaseTwoBelow: 0.5,
  tail: { tell: 1.1, color: 0xaad8ff },
} as const;

export function selectSouthwestMireCaimanAttack<T extends { name: string }>(
  attack: T | null, phaseTwoTail: T, key: string, hp: number, maxHp: number,
): T | null {
  return key === SOUTHWEST_MIRE_CAIMAN_PROPOSAL.key && attack?.name === "tail"
    && hp < maxHp * SOUTHWEST_MIRE_CAIMAN_PROPOSAL.phaseTwoBelow ? phaseTwoTail : attack;
}
