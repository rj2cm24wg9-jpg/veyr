import type { ZoneId } from "./zones.ts";

/**
 * Bosses share one shape on the server: a health pool per world, priced hits from the arena,
 * rewards granted once per character per world, a world flag on the kill. Health grows with the
 * number of fighters (not times four: each extra player adds `scale` of the base).
 */
export type BossDef = {
  id: string;
  name: string;
  /** the line under the name when the fight starts */
  title: string;
  zone: ZoneId;
  /** arena centre (local) and radius; hits are accepted from `reach` metres of the centre */
  x: number;
  z: number;
  r: number;
  reach: number;
  hp: number;
  scale: number;
  xp: number;
  crowns: number;
  rewards: [string, number][];
  /** world flag set when it falls */
  flag: string;
  music: string;
  /** world flags that must all be set before it will wake (Burger Land's lieutenants, in order, then Stevie) */
  needs?: string[];
  /** what the arena says while it is still shut */
  sealed?: string;
};

export const BOSSES: Record<string, BossDef> = {
  cookie: {
    id: "cookie", name: "Evil Toy Penguin Caller Cookie", title: "It bows. Then the toys stand up.", zone: "castle", x: 0, z: 104, r: 15, reach: 34,
    hp: 380, scale: 0.6, xp: 400, crowns: 80, rewards: [["wpn_cookie_blade", 1], ["wpn_cookie_pick", 1], ["key_cookie_core", 1]], flag: "cookie", music: "boss_cookie",
  },
  boe: {
    id: "boe", name: "Boe, the Collared Hound", title: "He wags. The collar glows.", zone: "kennel", x: 0, z: 116, r: 14, reach: 32,
    hp: 720, scale: 0.6, xp: 900, crowns: 200, rewards: [["wpn_smacko", 1], ["mat_boe_fang", 1], ["key_red_collar", 1]], flag: "boe", music: "boss_boe",
  },
  bram: {
    id: "bram", name: "Bram, Warden of the Giant Forest", title: "The trees lean in. He was a man once.", zone: "over", x: 40, z: 114, r: 10, reach: 30,
    hp: 600, scale: 0.6, xp: 700, crowns: 150, rewards: [["wpn_bram_maul", 1], ["mat_bram_heartwood", 1]], flag: "bram", music: "boss_boe",
  },
  finlay: {
    id: "finlay", name: "Finlay, Captain of the March", title: "He is already here. He is furious you are late.", zone: "keep", x: 0, z: 124, r: 16, reach: 36,
    hp: 1500, scale: 0.65, xp: 2500, crowns: 600,
    rewards: [["wpn_finlay_longsword", 1], ["arm_bk_head", 1], ["arm_bk_chest", 1], ["arm_bk_hands", 1], ["arm_bk_legs", 1], ["arm_bk_feet", 1]],
    flag: "finlay", music: "boss_finlay",
  },
  // STEVIE-03: Stevie's three lieutenants hold the road to the Griddle, one after another. Each pays out
  // part of the Griddle set (and Gus and Pete a sword), so the player meets Stevie dressed for him.
  gus: {
    id: "gus", name: "Gus, the Head Fry Cook", title: "Two baskets, one temper. Both are boiling.", zone: "burger", x: -20, z: 16, r: 8, reach: 16,
    hp: 320, scale: 0.6, xp: 250, crowns: 60, rewards: [["wpn_grease_sword", 1], ["arm_griddle_head", 1], ["arm_griddle_hands", 1]], flag: "gus", music: "boss_boe",
  },
  sal: {
    id: "sal", name: "Saucy Sal, the Sauce Boss", title: "Ketchup, mustard, and a lid she will not lift.", zone: "burger", x: 20, z: 30, r: 8, reach: 16,
    hp: 420, scale: 0.6, xp: 300, crowns: 80, rewards: [["arm_griddle_chest", 1], ["arm_griddle_legs", 1], ["arm_griddle_shield", 1]], flag: "sal", music: "boss_boe",
    needs: ["gus"], sealed: "Sal's sauce station is shut. Gus runs the fryers west of the arch; beat him first.",
  },
  pete: {
    id: "pete", name: "Pete the Pitmaster", title: "He has been smoking this one since dawn. It is you.", zone: "burger", x: -20, z: 46, r: 8, reach: 16,
    hp: 520, scale: 0.6, xp: 350, crowns: 100, rewards: [["wpn_charsteel_sword", 1], ["arm_griddle_feet", 1]], flag: "pete", music: "boss_boe",
    needs: ["gus", "sal"], sealed: "The smoke pit is banked down. Sal's sauce station east of the lane comes first.",
  },
  stevie: {
    id: "stevie", name: "Stevie, Lord of Burger Land", title: "He was only flipping burgers. Then you walked in.", zone: "burger", x: 0, z: 72, r: 15, reach: 34,
    hp: 900, scale: 0.6, xp: 1100, crowns: 250, rewards: [["wpn_stevie_flipper", 1], ["cons_greater_draught", 2], ["key_golden_patty", 1]], flag: "stevie", music: "boss_boe",
    needs: ["gus", "sal", "pete"], sealed: "The Griddle's lid is down. Stevie won't come out while his three lieutenants still stand.",
  },
  grave_king: {
    id: "grave_king", name: "The Grave King", title: "The court kneels. The femurs creak. He stands.", zone: "citadel", x: 0, z: 112, r: 16, reach: 36,
    hp: 2600, scale: 0.65, xp: 4200, crowns: 1000,
    rewards: [["wpn_grave_blade", 1], ["wpn_soulbreaker_pick", 1], ["key_crown_shard", 1], ["mat_king_marrow", 1]],
    flag: "grave_king", music: "boss_grave",
  },
};

/** Fighters that count toward a boss's health: 1..4. */
export function bossHp(def: BossDef, fighters: number): number {
  const n = Math.max(1, Math.min(4, Math.round(fighters)));
  return Math.round(def.hp * (1 + def.scale * (n - 1)));
}
