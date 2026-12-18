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
  grave_king: {
    id: "grave_king", name: "The Grave King", title: "The court kneels. The femurs creak. He stands.", zone: "citadel", x: 0, z: 112, r: 16, reach: 36,
    hp: 2600, scale: 0.65, xp: 4200, crowns: 1000,
    rewards: [["wpn_grave_blade", 1], ["wpn_soulbreaker_pick", 1], ["key_crown_shard", 1], ["mat_king_marrow", 1]],
    flag: "grave_king", music: "boss_grave",
  },
  // PROG-02: three beasts off the road (optional; each guards its own trophy) and three below the Violet Lode.
  hollow_bear: {
    id: "hollow_bear", name: "The Hollow Bear", title: "It sleeps in the hollow oak. It is not asleep.", zone: "hunt", x: -92, z: 110, r: 13, reach: 30,
    hp: 900, scale: 0.6, xp: 1100, crowns: 250, rewards: [["wpn_ursine_maul", 1], ["mat_bear_pelt", 5]], flag: "hollow_bear", music: "boss_boe",
  },
  broodmother: {
    id: "broodmother", name: "The Broodmother", title: "The silk twitches. A thousand legs answer.", zone: "mire", x: -96, z: 104, r: 13, reach: 30,
    hp: 1400, scale: 0.6, xp: 2000, crowns: 400, rewards: [["wpn_broodfang", 1], ["mat_brood_silk", 3]], flag: "broodmother", music: "boss_finlay",
  },
  tuskgrave: {
    id: "tuskgrave", name: "Tuskgrave", title: "The last of a herd the ash buried.", zone: "waste", x: 100, z: -136, r: 15, reach: 34,
    hp: 2200, scale: 0.62, xp: 3600, crowns: 700, rewards: [["wpn_tuskbreaker", 1], ["mat_tusk_ivory", 3]], flag: "tuskgrave", music: "boss_grave",
  },
  sump_mother: {
    id: "sump_mother", name: "The Sump Mother", title: "The forge drowned. Something was born in the water.", zone: "sump", x: 0, z: 120, r: 18, reach: 38,
    hp: 4200, scale: 0.65, xp: 8000, crowns: 1500, rewards: [["mat_sump_pearl", 2], ["wpn_tidecaller", 1]], flag: "sump_mother", music: "boss_finlay",
  },
  ash_wyrm: {
    id: "ash_wyrm", name: "The Ash Wyrm", title: "The gate was never for keeping it out.", zone: "wyrm", x: 0, z: 120, r: 19, reach: 40,
    hp: 7000, scale: 0.65, xp: 16000, crowns: 3000, rewards: [["mat_wyrm_scale", 3], ["wpn_wyrmfang", 1]], flag: "ash_wyrm", music: "boss_grave",
  },
  hydra: {
    id: "hydra", name: "The Veyr Hydra", title: "The heart of the world has teeth. Several sets.", zone: "heart", x: 0, z: 120, r: 20, reach: 42,
    hp: 9000, scale: 0.65, xp: 30000, crowns: 6000, rewards: [["mat_hydra_heart", 2], ["wpn_manythroat", 1]], flag: "hydra", music: "boss_grave",
  },
};

/** Fighters that count toward a boss's health: 1..4. */
export function bossHp(def: BossDef, fighters: number): number {
  const n = Math.max(1, Math.min(4, Math.round(fighters)));
  return Math.round(def.hp * (1 + def.scale * (n - 1)));
}
