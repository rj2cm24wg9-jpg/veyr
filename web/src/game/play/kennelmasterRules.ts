export const KENNELMASTER_PROPOSAL = {
  key: "knm",
  phaseTwoAt: 0.5,
  slam: { tell: 1.35, color: 0xbe82ff },
} as const;

export function selectKennelmasterAttack<T extends { name: string }>(
  attack: T | null, phaseTwoSlam: T, key: string, hp: number, maxHp: number,
): T | null {
  return key === KENNELMASTER_PROPOSAL.key && attack?.name === "slam"
    && hp <= maxHp * KENNELMASTER_PROPOSAL.phaseTwoAt ? phaseTwoSlam : attack;
}
