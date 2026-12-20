export const CART_HALL_WOLF_PROPOSAL = {
  key: "mn2",
  phaseTwoBelow: 0.5,
  pounce: { tell: 0.9, color: 0x79baff },
} as const;

export function selectCartHallWolfAttack<T extends { name: string }>(
  attack: T | null, phaseTwoPounce: T, key: string, hp: number, maxHp: number,
): T | null {
  return key === CART_HALL_WOLF_PROPOSAL.key && attack?.name === "pounce"
    && hp < maxHp * CART_HALL_WOLF_PROPOSAL.phaseTwoBelow ? phaseTwoPounce : attack;
}
