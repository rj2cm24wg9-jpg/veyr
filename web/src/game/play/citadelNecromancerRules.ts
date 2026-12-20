export const CITADEL_NECROMANCER_PROPOSAL = {
  key: "cn1",
  phaseTwoBelow: 0.5,
  soulfire: { tell: 1.25, color: 0xc491ff },
} as const;

export function selectCitadelNecromancerAttack<T extends { name: string }>(
  attack: T | null, phaseTwoSoulfire: T, key: string, hp: number, maxHp: number,
): T | null {
  return key === CITADEL_NECROMANCER_PROPOSAL.key && attack?.name === "soulfire"
    && hp < maxHp * CITADEL_NECROMANCER_PROPOSAL.phaseTwoBelow ? phaseTwoSoulfire : attack;
}
