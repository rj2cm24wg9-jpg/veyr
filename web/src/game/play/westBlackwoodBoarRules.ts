export const WEST_BLACKWOOD_BOAR_PROPOSAL = {
  key: "hb3",
  phaseTwoBelow: 0.5,
  charge: { tell: 1.15, color: 0xbd7afa },
} as const;

export function selectWestBlackwoodBoarAttack<T extends { name: string }>(
  attack: T | null, phaseTwoCharge: T, key: string, hp: number, maxHp: number,
): T | null {
  return key === WEST_BLACKWOOD_BOAR_PROPOSAL.key && attack?.name === "charge"
    && hp < maxHp * WEST_BLACKWOOD_BOAR_PROPOSAL.phaseTwoBelow ? phaseTwoCharge : attack;
}
