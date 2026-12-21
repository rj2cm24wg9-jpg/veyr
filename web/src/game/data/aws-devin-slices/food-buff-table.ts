/**
 * PROPOSAL DATA ONLY — not wired into the game.
 * Awaiting main-lane approval before integration.
 * Do not treat these values as canon; they exist solely for
 * design review and balance discussion.
 */

export interface FoodBuff {
  readonly id: string;
  readonly heal: number;
  readonly buffSeconds: number;
  readonly tier: number;
  readonly proposal: true;
}

export const FOOD_BUFF_TABLE: readonly FoodBuff[] = [
  { id: "food_blackened_marrow",   heal: 8,  buffSeconds: 30,  tier: 3,  proposal: true },
  { id: "food_ashen_gruel",       heal: 4,  buffSeconds: 0,   tier: 1,  proposal: true },
  { id: "food_crypt_venison",     heal: 18, buffSeconds: 60,  tier: 7,  proposal: true },
  { id: "food_plague_broth",      heal: 12, buffSeconds: 45,  tier: 5,  proposal: true },
  { id: "food_hollow_king_feast", heal: 35, buffSeconds: 120, tier: 12, proposal: true },
] as const;
