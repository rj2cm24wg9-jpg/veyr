export const ROCKING_HORSE_PROPOSAL = {
  phaseTwoAt: 0.5,
  charge: { name: "horse-locked-charge", tell: 1.15, color: 0x65c6ff },
  trackUntil: 0.35,
} as const;

export function selectHorseAttack<T extends { name: string }>(
  attack: T | null, phaseTwoCharge: T, hp: number, maxHp: number,
): T | null {
  return attack?.name === "charge" && hp <= maxHp * ROCKING_HORSE_PROPOSAL.phaseTwoAt
    ? phaseTwoCharge
    : attack;
}
