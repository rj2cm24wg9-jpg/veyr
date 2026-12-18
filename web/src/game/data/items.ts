import type { Station } from "./zones.ts";
import type { BaseStation } from "./base-stations.ts";

/**
 * Every item in the slice. Shared with the server (server/gen-seed.mjs writes vm_item_defs and
 * the recipes from these), so a number changed here changes on both sides.
 *
 * Tiers: 0 village, 1 flint and leather, 2 stone tools, 3 copper, 4 iron, 5 steel, 6 black iron
 * and the last uniques. A pick mines nodes up to its tier.
 */

export type Slot = "main" | "off" | "head" | "chest" | "hands" | "legs" | "feet" | "trinket" | "none";
export type Rarity = "common" | "uncommon" | "rare" | "epic" | "legendary" | "unique";
export type Family = "fists" | "dagger" | "sword" | "axe" | "mace" | "spear" | "greatsword" | "pick" | "bow" | "staff" | "shield" | "";
export type Kind = "mat" | "weapon" | "armour" | "key" | "consumable" | "coin" | "trinket";

export type ItemDef = {
  id: string;
  name: string;
  kind: Kind;
  stack: number;
  damage: number;
  stamLight: number;
  stamHeavy: number;
  range: number;
  defence: number;
  heal: number;
  tier: number;
  slot: Slot;
  /** model and swing set (sword, knife, pick, smacko...) */
  moveset: string;
  family: Family;
  element: "none" | "fire";
  soulbound: boolean;
  rarity: Rarity;
  /** price in crowns at a shop; selling pays 30% */
  value: number;
  /** armour set this piece belongs to */
  set?: string;
  /** a unique weapon's or set's special rule, shown in the bag */
  passive?: string;
};

export type RecipeDef<S extends string = Station> = {
  id: string;
  name: string;
  out: string;
  n?: number;
  station: S;
  inputs: { id: string; n: number }[];
  /** the character level the recipe unlocks at (1 when absent); the craft list hides it until then and the realm refuses it */
  level?: number;
};

export const RARITY_COLOR: Record<Rarity, string> = {
  common: "#e8e0d0", uncommon: "#8fd18a", rare: "#7fb2ff", epic: "#c38cff", legendary: "#ffb052", unique: "#ffd86a",
};

const base = {
  stack: 1, damage: 0, stamLight: 0, stamHeavy: 0, range: 0, defence: 0, heal: 0, tier: 0, slot: "none" as Slot, moveset: "", family: "" as Family,
  element: "none" as const, soulbound: false, rarity: "common" as Rarity, value: 1,
};

function mat(id: string, name: string, value: number, tier = 0, rarity: Rarity = "common", stack = 99): ItemDef {
  return { ...base, id, name, kind: "mat", stack, tier, value, rarity };
}

function weapon(
  id: string, name: string, family: Family, damage: number, range: number, light: number, heavy: number, tier: number, value: number,
  o: Partial<ItemDef> = {},
): ItemDef {
  const moveset = o.moveset ?? (family === "dagger" ? "knife" : family === "pick" ? "pick" : family);
  return { ...base, id, name, kind: "weapon", family, damage, range, stamLight: light, stamHeavy: heavy, tier, slot: "main", value, ...o, moveset };
}

function armour(id: string, name: string, slot: Slot, defence: number, tier: number, value: number, o: Partial<ItemDef> = {}): ItemDef {
  return { ...base, id, name, kind: "armour", slot, defence, tier, value, ...o };
}

function food(id: string, name: string, heal: number, value: number, o: Partial<ItemDef> = {}): ItemDef {
  return { ...base, id, name, kind: "consumable", stack: 20, heal, value, ...o };
}

function key(id: string, name: string, o: Partial<ItemDef> = {}): ItemDef {
  return { ...base, id, name, kind: "key", tier: 4, soulbound: true, rarity: "unique", value: 0, ...o };
}

/** A five-piece armour set: [head, chest, hands, legs, feet] defences. */
function set(prefix: string, names: [string, string, string, string, string], defs: number[], tier: number, value: number, o: Partial<ItemDef> = {}) {
  const slots: Slot[] = ["head", "chest", "hands", "legs", "feet"];
  const share = [0.18, 0.34, 0.12, 0.24, 0.12];
  return slots.map((slot, i) => armour(`arm_${prefix}_${slot}`, names[i], slot, defs[i], tier, Math.round(value * share[i]), o));
}

const LIST: ItemDef[] = [
  // ---- coin
  { ...base, id: "coin_crown", name: "Crowns", kind: "coin", stack: 99999, value: 1 },

  // ---- materials
  mat("mat_wood", "Wood", 1),
  mat("mat_flint", "Flint", 1),
  mat("mat_fibre", "Fibre", 1),
  mat("mat_stone", "Stone", 1),
  mat("mat_bone", "Bone", 2),
  mat("mat_leather", "Leather", 4),
  mat("mat_copper", "Copper", 4, 3),
  mat("mat_iron", "Iron", 9, 4),
  mat("mat_coal", "Coal", 5, 3),
  mat("mat_steel", "Steel Ingot", 26, 5, "uncommon"),
  mat("mat_wheat", "Wheat", 1),
  mat("mat_meat", "Raw Meat", 3),
  mat("mat_hound_hide", "Hound Hide", 14, 5, "uncommon"),
  mat("mat_boe_fang", "Boe's Fang", 120, 5, "unique", 5),
  mat("mat_bram_heartwood", "Bram's Heartwood", 120, 4, "unique", 5),
  mat("mat_king_marrow", "Marrow of the Grave King", 400, 7, "unique", 5),
  mat("mat_black_iron", "Black Iron", 40, 6, "rare"),
  mat("mat_ember_shard", "Ember Shard", 30, 5, "uncommon"),
  mat("herb_marigold", "Marigold", 2),
  mat("herb_rotcap", "Rotcap", 6, 0, "uncommon"),
  mat("herb_widowsveil", "Widowsveil", 9, 0, "uncommon"),

  // ---- weapons
  weapon("wpn_fists", "Fists", "fists", 4, 1.2, 6, 14, 0, 0, { moveset: "fists" }),
  weapon("wpn_stone_knife", "Stone Knife", "dagger", 10, 1.5, 7, 14, 1, 6),
  weapon("wpn_stone_pick", "Stone Pick", "pick", 7, 1.6, 8, 16, 2, 8),
  weapon("wpn_copper_pick", "Copper Pick", "pick", 9, 1.6, 8, 16, 3, 30),
  weapon("wpn_copper_sword", "Copper Sword", "sword", 14, 1.9, 9, 18, 3, 40),
  weapon("wpn_iron_sword", "Iron Sword", "sword", 19, 2, 10, 20, 4, 90),
  weapon("wpn_iron_pick", "Iron Pick", "pick", 12, 1.6, 8, 16, 4, 80),
  weapon("wpn_iron_axe", "Iron Axe", "axe", 23, 1.9, 12, 24, 4, 110, { passive: "Cleave: heavy swings hit everything in a wide arc." }),
  weapon("wpn_iron_mace", "Iron Mace", "mace", 21, 1.8, 11, 22, 4, 105, { passive: "Stun: heavy swings stagger longer." }),
  weapon("wpn_iron_spear", "Iron Spear", "spear", 18, 2.7, 9, 18, 4, 100, { passive: "Reach: strikes from further away." }),
  weapon("wpn_steel_sword", "Steel Sword", "sword", 26, 2.05, 10, 20, 5, 240, { rarity: "uncommon" }),
  weapon("wpn_steel_dagger", "Steel Dagger", "dagger", 19, 1.55, 6, 12, 5, 200, { rarity: "uncommon" }),
  weapon("wpn_steel_greatsword", "Steel Greatsword", "greatsword", 35, 2.45, 15, 30, 5, 320, { rarity: "uncommon", passive: "Heavy: slow, but each heavy swing breaks guards." }),
  weapon("wpn_ember_sword", "Emberforged Sword", "sword", 28, 2.05, 10, 20, 5, 480, { rarity: "rare", element: "fire", passive: "Ember edge: every hit burns, more so against cloth and wax." }),
  weapon("wpn_blackiron_sword", "Black Iron Sword", "sword", 33, 2.1, 10, 20, 6, 700, { rarity: "rare" }),
  // MAGE-01: the staff road (systems/combat/staff.ts says what each does for Ember); a pole's swing in melee
  weapon("wpn_ash_staff", "Ash Staff", "staff", 6, 2.0, 8, 16, 2, 40, { moveset: "spear", passive: "Ember: 15% hotter." }),
  weapon("wpn_oak_staff", "Oak Staff", "staff", 9, 2.0, 8, 16, 3, 120, { moveset: "spear", rarity: "uncommon", passive: "Ember: 30% hotter, 7 breath, quicker." }),
  weapon("wpn_ironwood_staff", "Ironwood Staff", "staff", 12, 2.0, 8, 16, 5, 420, { moveset: "spear", rarity: "rare", passive: "Ember: 50% hotter, 7 breath, quicker again." }),
  weapon("wpn_amethyst_staff", "Amethyst Staff", "staff", 16, 2.0, 8, 16, 6, 900, { moveset: "spear", rarity: "epic", passive: "Ember: 75% hotter, 6 breath, quick." }),
  weapon("wpn_grave_staff", "Grave Iron Staff", "staff", 20, 2.0, 8, 16, 7, 1600, { moveset: "spear", rarity: "epic", passive: "Ember: twice as hot, 6 breath, quickest." }),
  weapon("wpn_heartwood_axe", "Heartwood Hatchet", "axe", 30, 1.95, 12, 24, 4, 0, { rarity: "rare", soulbound: true }),
  weapon("wpn_crownbreaker_axe", "Crownbreaker Axe", "axe", 50, 1.95, 12, 24, 7, 0, { rarity: "unique", soulbound: true }),
  weapon("wpn_fangbreaker", "Fangbreaker Pickaxe", "pick", 18, 1.7, 8, 16, 6, 0, { rarity: "rare", soulbound: true, passive: "Mines black iron." }),
  weapon("wpn_cookie_blade", "Cookie's Blade", "sword", 22, 2, 9, 20, 4, 0, { moveset: "cookie_blade", soulbound: true, rarity: "unique", passive: "Lullaby: hits sometimes leave foes dizzy." }),
  weapon("wpn_cookie_pick", "Cookie's Pickaxe", "pick", 16, 1.7, 8, 16, 4, 0, { moveset: "cookie_pick", soulbound: true, rarity: "unique", passive: "Breaks iron the seal kept from you." }),
  weapon("wpn_smacko", "Smacko", "sword", 28, 1.9, 6, 13, 5, 0, { moveset: "smacko", soulbound: true, rarity: "unique", passive: "Smack: every fourth hit lands twice, and charged hits knock foes flying." }),
  weapon("wpn_finlay_longsword", "Finlay's Longsword", "greatsword", 40, 2.35, 10, 21, 6, 0, { moveset: "finlay", soulbound: true, rarity: "unique", passive: "Captain's Riposte: after a parry, your next hit deals double." }),
  weapon("wpn_bram_maul", "Bram's Thorn Maul", "mace", 30, 2.1, 12, 24, 4, 0, { soulbound: true, rarity: "unique", passive: "Rootbound: heavy swings sometimes root foes where they stand." }),

  // ---- shields
  armour("arm_stump_shield", "Stump Shield", "off", 6, 0, 10, { moveset: "shield", family: "shield" }),
  armour("arm_iron_shield", "Iron Heater Shield", "off", 10, 4, 120, { moveset: "shield", family: "shield" }),
  armour("arm_steel_kite", "Steel Kite Shield", "off", 14, 5, 280, { moveset: "shield", family: "shield", rarity: "uncommon" }),

  // ---- body armour
  armour("arm_cloth", "Village Wool", "chest", 0, 0, 2),
  ...set("leather", ["Leather Cap", "Leather Jerkin", "Leather Gloves", "Leather Trousers", "Leather Boots"], [2, 5, 1, 3, 1], 1, 70),
  ...set("iron", ["Iron Helm", "Iron Mail", "Iron Gauntlets", "Iron Greaves", "Iron Boots"], [4, 9, 2, 6, 3], 4, 420),
  ...set("steel", ["Steel Helm", "Steel Cuirass", "Steel Gauntlets", "Steel Legplates", "Steel Sabatons"], [6, 13, 3, 9, 4], 5, 980, { rarity: "uncommon" }),
  ...set("hound", ["Houndhide Hood", "Houndhide Coat", "Houndhide Grips", "Houndhide Leggings", "Houndhide Boots"], [5, 11, 3, 7, 3], 5, 1100, { rarity: "rare", set: "hound" }),
  ...set("bk", ["Black Knight Helm", "Black Knight Cuirass", "Black Knight Gauntlets", "Black Knight Greaves", "Black Knight Sabatons"], [8, 17, 4, 12, 5], 6, 0, { rarity: "legendary", set: "bk", soulbound: true }),

  // ---- trinkets
  { ...base, id: "trk_hound_bell", name: "Elspeth's Hound Bell", kind: "trinket", slot: "trinket", tier: 5, rarity: "rare", soulbound: true, value: 0, passive: "Hounds and wolves leave you be until you strike them." },

  // ---- consumables
  food("cons_bandage", "Bandage", 28, 6, { stack: 10 }),
  food("cons_draught", "Healing Draught", 60, 28, { stack: 10, rarity: "uncommon" }),
  food("cons_greater_draught", "Greater Draught", 110, 90, { stack: 10, rarity: "rare" }),
  food("cons_rot_tonic", "Rot Tonic", 25, 40, { stack: 10, rarity: "uncommon", passive: "Clears rot and the Mire's sickness." }),
  food("cons_bread", "Harrenvale Loaf", 30, 8),
  food("cons_roast", "Roast Meat", 42, 12),
  food("cons_stew", "Hunter's Stew", 75, 30, { rarity: "uncommon" }),

  // ---- keys and quest items
  key("key_cookie_core", "Cookie's Core"),
  key("key_red_collar", "Boe's Red Collar"),
  key("key_crown_shard", "Crown Shard", { tier: 7 }),

  // ---- Chapter II: the Undead Wasteland
  mat("mat_grave_iron", "Grave Iron", 60, 7, "rare"),
  mat("mat_grave_dust", "Grave Dust", 8, 6, "uncommon"),
  mat("mat_tallow", "Tallow", 6, 5),
  mat("mat_ruined_banner", "Ruined Banner", 40, 6, "rare", 10),
  food("cons_last_rites", "Last Rites Draught", 160, 140, { stack: 10, rarity: "epic" }),
  weapon("wpn_graveiron_sword", "Grave Iron Sword", "sword", 39, 2.15, 10, 20, 7, 1100, { rarity: "epic" }),
  weapon("wpn_graveiron_axe", "Grave Iron Axe", "axe", 44, 1.95, 12, 24, 7, 1150, { rarity: "epic" }),
  weapon("wpn_grave_blade", "Grave King's Blade", "greatsword", 52, 2.45, 11, 22, 7, 0, { moveset: "greatsword", soulbound: true, rarity: "unique", passive: "Soul Harvest: each kill restores 12 health." }),
  weapon("wpn_soulbreaker_pick", "Soulbreaker Pickaxe", "pick", 22, 1.7, 8, 16, 7, 0, { soulbound: true, rarity: "unique", passive: "Breaks grave iron and the ore under noble tombs." }),
  armour("arm_gi_head", "Grave Iron Helm", "head", 15, 7, 600, { rarity: "epic" }),
  armour("arm_gi_chest", "Grave Iron Hauberk", "chest", 26, 7, 1000, { rarity: "epic" }),
  armour("arm_gi_hands", "Grave Iron Gauntlets", "hands", 10, 7, 450, { rarity: "epic" }),
  armour("arm_gi_legs", "Grave Iron Greaves", "legs", 18, 7, 700, { rarity: "epic" }),
  armour("arm_gi_feet", "Grave Iron Sabatons", "feet", 10, 7, 450, { rarity: "epic" }),

  weapon("wpn_steel_spear", "Steel Pike", "spear", 24, 2.8, 10, 20, 5, 260, { rarity: "uncommon", passive: "Reach: strikes from further away." }),
  weapon("wpn_blackiron_mace", "Black Iron Mace", "mace", 30, 1.85, 11, 22, 6, 720, { rarity: "rare", passive: "Stun: heavy swings stagger longer." }),
  weapon("wpn_graveiron_dagger", "Grave Iron Dirk", "dagger", 28, 1.6, 7, 14, 7, 850, { rarity: "epic" }),
  armour("arm_gi_shield", "Grave Iron Ward", "off", 18, 7, 760, { moveset: "shield", family: "shield", rarity: "epic" }),
  mat("mat_boar_haunch", "Boar Haunch", 4, 0, "uncommon"),

  // ---- the deep ores: mined from seams, smelted into bars at a homestead furnace
  mat("mat_tin", "Tin Ore", 3, 2),
  mat("mat_silver", "Silver Ore", 14, 4, "uncommon"),
  mat("mat_gold", "Gold Ore", 24, 5, "uncommon"),
  mat("gem_amethyst", "Amethyst", 30, 3, "uncommon", 50),
  mat("gem_sapphire", "Sapphire", 60, 5, "rare", 50),
  mat("gem_ruby", "Ruby", 90, 6, "rare", 50),
  food("cons_boar_roast", "Herbed Boar Roast", 90, 36, { rarity: "uncommon" }),

  // ---- the hunt: what bone and hide are good for beyond the tanner's list
  food("cons_bone_broth", "Bone Broth", 55, 16),
  armour("arm_hunter_hands", "Bone-Studded Bracers", "hands", 2, 2, 18),
  food("cons_meat_skewer", "Herbed Meat Skewer", 50, 14),
  food("cons_jerky", "Smoked Jerky", 30, 8),
  food("cons_marrow_pie", "Marrow Pie", 65, 20),
  weapon("wpn_stone_hatchet", "Stone Hatchet", "axe", 10, 1.8, 10, 20, 2, 10),
  mat("mat_oak", "Seasoned Oak", 6, 2),
  mat("mat_ironwood", "Ironwood", 16, 4, "uncommon"),
  armour("arm_oak_shield", "Oak Round Shield", "off", 8, 2, 24, { moveset: "shield", family: "shield" }),
  weapon("wpn_ironwood_spear", "Ironwood Spear", "spear", 20, 2.75, 9, 18, 4, 120, { passive: "Reach: strikes from further away." }),

  // ---- the archer's path: each bow is made from the one before it (ARCHER_PATH in data/archery.ts)
  weapon("wpn_hunting_bow", "Hunting Bow", "bow", 12, 9, 8, 16, 2, 26, { passive: "Loose: strikes along a narrow line, far off." }),
  weapon("wpn_oak_longbow", "Oak Longbow", "bow", 17, 10.5, 8, 17, 3, 75, { passive: "Loose: strikes along a narrow line, far off." }),
  weapon("wpn_horn_recurve", "Horn Recurve", "bow", 22, 11.5, 8, 17, 4, 160, { rarity: "uncommon", passive: "Loose: strikes along a narrow line, far off." }),
  weapon("wpn_ironwood_warbow", "Ironwood Warbow", "bow", 29, 13, 9, 19, 5, 320, { rarity: "uncommon", passive: "Full draw: heavy shots carry three paces further." }),
  weapon("wpn_ember_bow", "Emberstring Bow", "bow", 33, 13.5, 9, 19, 6, 640, { rarity: "rare", element: "fire", passive: "Ember string: every arrow burns, more so against cloth and wax." }),

  // ---- PROG-02: what the new bosses leave, and what lives around them
  mat("mat_bear_pelt", "Hollow Bear Pelt", 120, 4, "rare", 20),
  mat("mat_brood_silk", "Broodmother's Silk", 220, 6, "rare", 20),
  mat("mat_tusk_ivory", "Tuskgrave Ivory", 340, 7, "rare", 20),
  mat("mat_sump_pearl", "Sump Pearl", 600, 8, "epic", 20),
  mat("mat_wyrm_scale", "Ash Wyrm Scale", 900, 9, "epic", 20),
  mat("mat_hydra_heart", "Heart of the Many-Throated", 1500, 10, "legendary", 10),
  mat("mat_chitin", "Cave Chitin", 18, 6, "uncommon"),
  mat("mat_warg_pelt", "Warg Pelt", 30, 7, "uncommon"),
  mat("mat_ooze_gel", "Black Ooze", 26, 8, "uncommon"),
  // ---- PROG-02: the deep metals. A pick breaks ore up to its tier; each deep pick wants a boss's trophy
  mat("mat_moonsilver", "Moonsilver", 90, 8, "rare"),
  mat("mat_ashsteel", "Ashsteel", 140, 9, "epic"),
  mat("mat_veyrite", "Veyrite", 220, 10, "legendary"),
  weapon("wpn_pearlbreaker_pick", "Pearlbreaker Pick", "pick", 25, 1.7, 8, 16, 8, 1400, { rarity: "epic", passive: "Breaks moonsilver." }),
  weapon("wpn_moonsilver_pick", "Moonsilver Pick", "pick", 28, 1.7, 8, 16, 9, 2600, { rarity: "epic", passive: "Breaks ashsteel." }),
  weapon("wpn_ashsteel_pick", "Ashsteel Pick", "pick", 31, 1.75, 8, 16, 10, 4200, { rarity: "legendary", passive: "Breaks veyrite, the deepest ore." }),
  // tier 8: moonsilver
  weapon("wpn_moonsilver_sword", "Moonsilver Sword", "sword", 46, 2.15, 10, 20, 8, 1900, { rarity: "epic" }),
  weapon("wpn_moonsilver_greatsword", "Moonsilver Greatsword", "greatsword", 60, 2.5, 15, 30, 8, 2300, { rarity: "epic", passive: "Heavy: slow, but each heavy swing breaks guards." }),
  weapon("wpn_moonsilver_axe", "Moonsilver Axe", "axe", 52, 1.95, 12, 24, 8, 2000, { rarity: "epic", passive: "Cleave: heavy swings hit everything in a wide arc." }),
  weapon("wpn_moonsilver_hammer", "Moonsilver Warhammer", "mace", 50, 1.9, 11, 22, 8, 2000, { rarity: "epic", passive: "Stun: heavy swings stagger longer." }),
  weapon("wpn_moonsilver_spear", "Moonsilver Spear", "spear", 44, 2.85, 10, 20, 8, 1900, { rarity: "epic", passive: "Reach: strikes from further away." }),
  weapon("wpn_moonsilver_bow", "Moonsilver Longbow", "bow", 40, 14, 9, 19, 7, 2100, { rarity: "epic", passive: "Full draw: heavy shots carry three paces further." }),
  // tier 9: ashsteel
  weapon("wpn_ashsteel_sword", "Ashsteel Sword", "sword", 54, 2.2, 10, 20, 9, 3200, { rarity: "epic", element: "fire", passive: "Ember edge: every hit burns, more so against cloth and wax." }),
  weapon("wpn_ashsteel_greatsword", "Ashsteel Greatsword", "greatsword", 70, 2.5, 15, 30, 9, 3800, { rarity: "epic", passive: "Heavy: slow, but each heavy swing breaks guards." }),
  weapon("wpn_ashsteel_axe", "Ashsteel Axe", "axe", 61, 2.0, 12, 24, 9, 3400, { rarity: "epic", passive: "Cleave: heavy swings hit everything in a wide arc." }),
  weapon("wpn_ashsteel_hammer", "Ashsteel Warhammer", "mace", 58, 1.9, 11, 22, 9, 3400, { rarity: "epic", passive: "Stun: heavy swings stagger longer." }),
  weapon("wpn_ashsteel_spear", "Ashsteel Spear", "spear", 51, 2.9, 10, 20, 9, 3200, { rarity: "epic", passive: "Reach: strikes from further away." }),
  weapon("wpn_ashsteel_bow", "Ashsteel Warbow", "bow", 47, 14.5, 9, 19, 8, 3500, { rarity: "epic", element: "fire", passive: "Ember string: every arrow burns, more so against cloth and wax." }),
  // tier 10: veyrite
  weapon("wpn_veyrite_sword", "Veyrite Sword", "sword", 63, 2.2, 10, 20, 10, 5200, { rarity: "legendary" }),
  weapon("wpn_veyrite_greatsword", "Veyrite Greatsword", "greatsword", 82, 2.55, 15, 30, 10, 6000, { rarity: "legendary", passive: "Heavy: slow, but each heavy swing breaks guards." }),
  weapon("wpn_veyrite_axe", "Veyrite Axe", "axe", 71, 2.0, 12, 24, 10, 5500, { rarity: "legendary", passive: "Cleave: heavy swings hit everything in a wide arc." }),
  weapon("wpn_veyrite_hammer", "Veyrite Warhammer", "mace", 68, 1.95, 11, 22, 10, 5500, { rarity: "legendary", passive: "Stun: heavy swings stagger longer." }),
  weapon("wpn_veyrite_spear", "Veyrite Spear", "spear", 60, 2.95, 10, 20, 10, 5200, { rarity: "legendary", passive: "Reach: strikes from further away." }),
  weapon("wpn_veyrite_bow", "Veyrite Bow", "bow", 55, 15, 9, 19, 9, 5600, { rarity: "legendary", passive: "Full draw: heavy shots carry three paces further." }),
  ...set("bear", ["Bearhide Hood", "Bearhide Coat", "Bearhide Mitts", "Bearhide Leggings", "Bearhide Boots"], [5, 10, 3, 7, 3], 4, 900, { rarity: "rare", set: "bear" }),
  ...set("moon", ["Moonsilver Helm", "Moonsilver Plate", "Moonsilver Gauntlets", "Moonsilver Greaves", "Moonsilver Sabatons"], [18, 30, 12, 21, 12], 8, 5200, { rarity: "epic", set: "moon" }),
  ...set("ash", ["Ashsteel Helm", "Ashsteel Warplate", "Ashsteel Gauntlets", "Ashsteel Greaves", "Ashsteel Sabatons"], [21, 35, 14, 24, 14], 9, 8200, { rarity: "epic", set: "ash" }),
  ...set("veyr", ["Veyrite Crown-Helm", "Veyrite Regalia", "Veyrite Gauntlets", "Veyrite Greaves", "Veyrite Sabatons"], [24, 40, 16, 28, 16], 10, 12500, { rarity: "legendary", set: "veyr" }),
  // ---- PROG-02: one weapon each boss keeps for whoever brings it down
  weapon("wpn_ursine_maul", "Hollow Bear's Maul", "mace", 31, 1.95, 11, 22, 4, 0, { soulbound: true, rarity: "unique", passive: "Thick Hide: while it is in hand, blows that reach you deal 10% less." }),
  weapon("wpn_broodfang", "Broodfang", "dagger", 36, 1.6, 7, 14, 6, 0, { soulbound: true, rarity: "unique", passive: "Venom: every fifth hit lands twice." }),
  weapon("wpn_tuskbreaker", "Tuskbreaker", "mace", 50, 2.0, 12, 24, 7, 0, { soulbound: true, rarity: "unique", passive: "Trample: heavy swings deal 20% more." }),
  weapon("wpn_tidecaller", "Tidecaller", "spear", 52, 3.0, 10, 20, 8, 0, { soulbound: true, rarity: "unique", passive: "Undertow: each kill restores 16 health." }),
  weapon("wpn_wyrmfang", "Wyrmfang", "greatsword", 78, 2.5, 14, 28, 9, 0, { soulbound: true, rarity: "unique", element: "fire", passive: "Wyrmfire: every hit burns, and heavy swings deal 15% more." }),
  weapon("wpn_manythroat", "Many-Throat", "axe", 86, 2.05, 12, 24, 10, 0, { soulbound: true, rarity: "unique", passive: "Regrowth: each kill restores 24 health." }),
];

export const ITEMS: Record<string, ItemDef> = Object.fromEntries(LIST.map((d) => [d.id, d]));

export const BASE_ITEMS = [
  armour("arm_home_buckler", "Oak Buckler", "off", 6, 2, 8, { moveset: "shield" }),
  weapon("wpn_home_forged_blade", "Hearthforged Blade", "sword", 21, 2.4, 12, 23, 4, 24),
  weapon("wpn_home_forged_axe", "Riveted War Axe", "axe", 29, 2.5, 15, 27, 5, 38, { rarity: "uncommon" }),
  food("cons_home_salve", "Hearth Salve", 32, 6),
  armour("arm_home_hardened_vest", "Hardened Hide Vest", "chest", 8, 3, 16),
  armour("arm_home_band_shield", "Ironband Shield", "off", 14, 4, 24, { moveset: "shield" }),
  weapon("wpn_home_tongspear", "Ember-Tip Spear", "spear", 30, 3.3, 14, 25, 5, 40, { rarity: "uncommon" }),
  armour("arm_home_rivet_legs", "Riveted Greaves", "legs", 11, 4, 25),
  food("cons_home_balm", "Ember Balm", 65, 18, { rarity: "uncommon" }),
  armour("arm_home_hound_boots", "Trailrunner Boots", "feet", 11, 5, 29, { rarity: "uncommon" }),

  // ---- furnace and sawmill goods
  mat("mat_bronze_bar", "Bronze Bar", 12, 3),
  mat("mat_silver_bar", "Silver Bar", 40, 4, "uncommon"),
  mat("mat_gold_bar", "Gold Bar", 70, 5, "uncommon"),
  mat("mat_brick", "Stone Brick", 2, 2),
  mat("mat_glass", "Glass Pane", 4, 3),
  mat("mat_plank", "Oak Plank", 2, 1),

  // ---- tools and weapons forged at home
  weapon("wpn_home_bronze_pick", "Bronze Pick", "pick", 10, 1.6, 8, 16, 3, 22),
  weapon("wpn_home_steel_pick", "Steel Pick", "pick", 15, 1.65, 8, 16, 5, 90, { rarity: "uncommon" }),
  weapon("wpn_home_blackiron_pick", "Black Iron Pick", "pick", 19, 1.7, 8, 16, 6, 260, { rarity: "rare" }),
  weapon("wpn_home_bronze_sword", "Bronze Sword", "sword", 16, 1.95, 9, 18, 3, 30),
  weapon("wpn_home_bronze_mace", "Bronze Mace", "mace", 18, 1.8, 11, 22, 3, 32, { passive: "Stun: heavy swings stagger longer." }),
  weapon("wpn_home_silver_sword", "Silver Longsword", "sword", 27, 2.1, 10, 20, 5, 160, { rarity: "uncommon" }),
  weapon("wpn_home_silver_spear", "Silver Glaive", "spear", 25, 2.85, 10, 20, 5, 170, { rarity: "uncommon", passive: "Reach: strikes from further away." }),
  weapon("wpn_home_gold_greatsword", "Gilded Greatsword", "greatsword", 40, 2.5, 15, 30, 6, 420, { rarity: "rare", passive: "Heavy: slow, but each heavy swing breaks guards." }),
  weapon("wpn_home_ruby_blade", "Rubyheart Blade", "sword", 35, 2.15, 10, 20, 6, 520, { rarity: "epic", element: "fire", passive: "Ember edge: every hit burns, more so against cloth and wax." }),
  armour("arm_home_bronze_shield", "Bronze Round Shield", "off", 9, 3, 24, { moveset: "shield", family: "shield" }),
  armour("arm_home_silver_shield", "Silver Kite Shield", "off", 15, 5, 140, { moveset: "shield", family: "shield", rarity: "uncommon" }),

  // ---- armour sets
  ...set("home_bronze", ["Bronze Helm", "Bronze Scale Coat", "Bronze Bracers", "Bronze Greaves", "Bronze Boots"], [3, 7, 2, 5, 2], 3, 110),
  ...set("home_silver", ["Silver Helm", "Silver Breastplate", "Silver Gauntlets", "Silver Legplates", "Silver Sabatons"], [6, 13, 3, 9, 4], 5, 700, { rarity: "uncommon" }),
  ...set("home_gold", ["Gilded Helm", "Gilded Cuirass", "Gilded Gauntlets", "Gilded Greaves", "Gilded Sabatons"], [8, 16, 4, 11, 5], 6, 1400, { rarity: "rare" }),

  // ---- the jeweller's work: a trinket that guards
  armour("trk_home_amethyst_ring", "Amethyst Ring", "trinket", 2, 3, 60, { rarity: "uncommon" }),
  armour("trk_home_sapphire_amulet", "Sapphire Amulet", "trinket", 4, 5, 160, { rarity: "rare" }),
  armour("trk_home_ruby_amulet", "Ruby Amulet", "trinket", 6, 6, 300, { rarity: "epic" }),
  armour("arm_home_gold_circlet", "Jewelled Circlet", "head", 9, 6, 380, { rarity: "epic" }),

  // ---- the alchemist's shelf
  food("cons_home_amethyst_tonic", "Amethyst Tonic", 95, 30, { stack: 10, rarity: "uncommon" }),
  food("cons_home_ruby_elixir", "Ruby Elixir", 150, 80, { stack: 10, rarity: "rare" }),
  food("cons_home_miner_pie", "Miner's Pie", 55, 14),

  // ---- SURVIVAL-01: cooked at the homestead campfire and furnace (see systems/hunger.ts for how much each fills)
  food("cons_home_flatbread", "Campfire Flatbread", 18, 4),
  food("cons_home_spit_haunch", "Spit-Roast Haunch", 70, 26, { rarity: "uncommon" }),
  food("cons_home_hearth_feast", "Hearthkeeper's Feast", 110, 60, { rarity: "rare" }),
];

export const PLAY_ITEMS = { ...ITEMS, ...Object.fromEntries(BASE_ITEMS.map((d) => [d.id, d])) };

export type BaseRecipe = RecipeDef<BaseStation> & { stationTier: 1 | 2 };
export const BASE_RECIPES: readonly BaseRecipe[] = [
  { id: "recipe_home_oak_buckler", name: "Oak Buckler", out: "arm_home_buckler", station: "base_workbench", stationTier: 1, inputs: [{ id: "mat_wood", n: 5 }, { id: "mat_fibre", n: 2 }] },
  { id: "recipe_home_blade", name: "Hearthforged Blade", out: "wpn_home_forged_blade", station: "base_forge", stationTier: 1, inputs: [{ id: "mat_copper", n: 4 }, { id: "mat_coal", n: 1 }, { id: "mat_wood", n: 2 }] },
  { id: "recipe_home_axe", name: "Riveted War Axe", out: "wpn_home_forged_axe", station: "base_anvil", stationTier: 2, level: 8, inputs: [{ id: "mat_iron", n: 5 }, { id: "mat_coal", n: 3 }, { id: "mat_wood", n: 2 }] },
  { id: "recipe_home_salve", name: "Hearth Salve", out: "cons_home_salve", station: "base_alchemy", stationTier: 1, inputs: [{ id: "herb_marigold", n: 3 }, { id: "mat_fibre", n: 1 }] },
  { id: "recipe_home_vest", name: "Hardened Hide Vest", out: "arm_home_hardened_vest", station: "base_rack", stationTier: 1, inputs: [{ id: "mat_leather", n: 4 }, { id: "mat_bone", n: 2 }] },
  { id: "recipe_home_ember_spear", name: "Ember-Tip Spear", out: "wpn_home_tongspear", station: "base_forge", stationTier: 2, level: 8, inputs: [{ id: "mat_iron", n: 4 }, { id: "mat_coal", n: 3 }, { id: "mat_wood", n: 3 }] },
  { id: "recipe_home_balm", name: "Ember Balm", out: "cons_home_balm", station: "base_alchemy", stationTier: 2, level: 5, inputs: [{ id: "cons_home_salve", n: 1 }, { id: "herb_widowsveil", n: 2 }] },
  { id: "recipe_home_trail_boots", name: "Trailrunner Boots", out: "arm_home_hound_boots", station: "base_rack", stationTier: 2, level: 6, inputs: [{ id: "mat_hound_hide", n: 2 }, { id: "mat_bone", n: 2 }] },
  { id: "recipe_home_ironband", name: "Ironband Shield", out: "arm_home_band_shield", station: "base_workbench", stationTier: 2, level: 5, inputs: [{ id: "mat_iron", n: 3 }, { id: "mat_wood", n: 3 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_home_rivet_iron", name: "Riveted Greaves", out: "arm_home_rivet_legs", station: "base_anvil", stationTier: 1, inputs: [{ id: "mat_iron", n: 3 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_home_charcoal", name: "Charcoal", out: "mat_coal", station: "base_furnace", stationTier: 1, inputs: [{ id: "mat_wood", n: 4 }] },
  { id: "recipe_home_bronze_bar", name: "Bronze Bar", out: "mat_bronze_bar", station: "base_furnace", stationTier: 1, n: 2, inputs: [{ id: "mat_copper", n: 3 }, { id: "mat_tin", n: 1 }, { id: "mat_coal", n: 1 }] },
  { id: "recipe_home_brick", name: "Stone Brick", out: "mat_brick", station: "base_furnace", stationTier: 1, n: 4, inputs: [{ id: "mat_stone", n: 3 }, { id: "mat_coal", n: 1 }] },
  { id: "recipe_home_glass", name: "Glass Pane", out: "mat_glass", station: "base_furnace", stationTier: 1, n: 2, inputs: [{ id: "mat_stone", n: 2 }, { id: "mat_coal", n: 1 }] },
  { id: "recipe_home_steel", name: "Steel Ingot", out: "mat_steel", station: "base_furnace", stationTier: 2, level: 6, inputs: [{ id: "mat_iron", n: 2 }, { id: "mat_coal", n: 2 }] },
  { id: "recipe_home_silver_bar", name: "Silver Bar", out: "mat_silver_bar", station: "base_furnace", stationTier: 2, level: 7, inputs: [{ id: "mat_silver", n: 3 }, { id: "mat_coal", n: 1 }] },
  { id: "recipe_home_gold_bar", name: "Gold Bar", out: "mat_gold_bar", station: "base_furnace", stationTier: 2, level: 9, inputs: [{ id: "mat_gold", n: 3 }, { id: "mat_coal", n: 2 }] },
  { id: "recipe_home_plank", name: "Oak Plank", out: "mat_plank", station: "base_sawmill", stationTier: 1, n: 3, inputs: [{ id: "mat_wood", n: 2 }] },
  { id: "recipe_home_bronze_pick", name: "Bronze Pick", out: "wpn_home_bronze_pick", station: "base_workbench", stationTier: 1, inputs: [{ id: "mat_bronze_bar", n: 3 }, { id: "mat_plank", n: 2 }] },
  { id: "recipe_home_bronze_shield", name: "Bronze Round Shield", out: "arm_home_bronze_shield", station: "base_workbench", stationTier: 1, inputs: [{ id: "mat_bronze_bar", n: 3 }, { id: "mat_plank", n: 3 }] },
  { id: "recipe_home_bronze_sword", name: "Bronze Sword", out: "wpn_home_bronze_sword", station: "base_anvil", stationTier: 1, inputs: [{ id: "mat_bronze_bar", n: 4 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_home_bronze_mace", name: "Bronze Mace", out: "wpn_home_bronze_mace", station: "base_anvil", stationTier: 1, inputs: [{ id: "mat_bronze_bar", n: 5 }, { id: "mat_plank", n: 1 }] },
  { id: "recipe_home_bronze_head", name: "Bronze Helm", out: "arm_home_bronze_head", station: "base_anvil", stationTier: 1, inputs: [{ id: "mat_bronze_bar", n: 4 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_home_bronze_chest", name: "Bronze Scale Coat", out: "arm_home_bronze_chest", station: "base_anvil", stationTier: 1, inputs: [{ id: "mat_bronze_bar", n: 7 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_home_bronze_hands", name: "Bronze Bracers", out: "arm_home_bronze_hands", station: "base_anvil", stationTier: 1, inputs: [{ id: "mat_bronze_bar", n: 3 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_home_bronze_legs", name: "Bronze Greaves", out: "arm_home_bronze_legs", station: "base_anvil", stationTier: 1, inputs: [{ id: "mat_bronze_bar", n: 5 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_home_bronze_feet", name: "Bronze Boots", out: "arm_home_bronze_feet", station: "base_anvil", stationTier: 1, inputs: [{ id: "mat_bronze_bar", n: 3 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_home_steel_pick", name: "Steel Pick", out: "wpn_home_steel_pick", station: "base_anvil", stationTier: 2, level: 7, inputs: [{ id: "mat_steel", n: 3 }, { id: "mat_plank", n: 2 }] },
  { id: "recipe_home_blackiron_pick", name: "Black Iron Pick", out: "wpn_home_blackiron_pick", station: "base_anvil", stationTier: 2, level: 11, inputs: [{ id: "mat_black_iron", n: 4 }, { id: "mat_steel", n: 2 }, { id: "mat_plank", n: 2 }] },
  { id: "recipe_home_silver_sword", name: "Silver Longsword", out: "wpn_home_silver_sword", station: "base_anvil", stationTier: 2, level: 8, inputs: [{ id: "mat_silver_bar", n: 4 }, { id: "mat_steel", n: 1 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_home_silver_spear", name: "Silver Glaive", out: "wpn_home_silver_spear", station: "base_anvil", stationTier: 2, level: 8, inputs: [{ id: "mat_silver_bar", n: 3 }, { id: "mat_plank", n: 3 }] },
  { id: "recipe_home_silver_shield", name: "Silver Kite Shield", out: "arm_home_silver_shield", station: "base_anvil", stationTier: 2, level: 8, inputs: [{ id: "mat_silver_bar", n: 4 }, { id: "mat_plank", n: 2 }] },
  { id: "recipe_home_silver_head", name: "Silver Helm", out: "arm_home_silver_head", station: "base_anvil", stationTier: 2, level: 8, inputs: [{ id: "mat_silver_bar", n: 3 }, { id: "mat_leather", n: 2 }] },
  { id: "recipe_home_silver_chest", name: "Silver Breastplate", out: "arm_home_silver_chest", station: "base_anvil", stationTier: 2, level: 8, inputs: [{ id: "mat_silver_bar", n: 6 }, { id: "mat_leather", n: 2 }] },
  { id: "recipe_home_silver_hands", name: "Silver Gauntlets", out: "arm_home_silver_hands", station: "base_anvil", stationTier: 2, level: 8, inputs: [{ id: "mat_silver_bar", n: 2 }, { id: "mat_leather", n: 2 }] },
  { id: "recipe_home_silver_legs", name: "Silver Legplates", out: "arm_home_silver_legs", station: "base_anvil", stationTier: 2, level: 8, inputs: [{ id: "mat_silver_bar", n: 4 }, { id: "mat_leather", n: 2 }] },
  { id: "recipe_home_silver_feet", name: "Silver Sabatons", out: "arm_home_silver_feet", station: "base_anvil", stationTier: 2, level: 8, inputs: [{ id: "mat_silver_bar", n: 2 }, { id: "mat_leather", n: 2 }] },
  { id: "recipe_home_gold_greatsword", name: "Gilded Greatsword", out: "wpn_home_gold_greatsword", station: "base_anvil", stationTier: 2, level: 11, inputs: [{ id: "mat_gold_bar", n: 5 }, { id: "mat_steel", n: 2 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_home_gold_head", name: "Gilded Helm", out: "arm_home_gold_head", station: "base_anvil", stationTier: 2, level: 11, inputs: [{ id: "mat_gold_bar", n: 3 }, { id: "mat_steel", n: 1 }, { id: "mat_hound_hide", n: 1 }] },
  { id: "recipe_home_gold_chest", name: "Gilded Cuirass", out: "arm_home_gold_chest", station: "base_anvil", stationTier: 2, level: 11, inputs: [{ id: "mat_gold_bar", n: 6 }, { id: "mat_steel", n: 1 }, { id: "mat_hound_hide", n: 1 }] },
  { id: "recipe_home_gold_hands", name: "Gilded Gauntlets", out: "arm_home_gold_hands", station: "base_anvil", stationTier: 2, level: 11, inputs: [{ id: "mat_gold_bar", n: 2 }, { id: "mat_steel", n: 1 }, { id: "mat_hound_hide", n: 1 }] },
  { id: "recipe_home_gold_legs", name: "Gilded Greaves", out: "arm_home_gold_legs", station: "base_anvil", stationTier: 2, level: 11, inputs: [{ id: "mat_gold_bar", n: 4 }, { id: "mat_steel", n: 1 }, { id: "mat_hound_hide", n: 1 }] },
  { id: "recipe_home_gold_feet", name: "Gilded Sabatons", out: "arm_home_gold_feet", station: "base_anvil", stationTier: 2, level: 11, inputs: [{ id: "mat_gold_bar", n: 2 }, { id: "mat_steel", n: 1 }, { id: "mat_hound_hide", n: 1 }] },
  { id: "recipe_home_amethyst_ring", name: "Amethyst Ring", out: "trk_home_amethyst_ring", station: "base_jeweller", stationTier: 1, level: 4, inputs: [{ id: "gem_amethyst", n: 2 }, { id: "mat_bronze_bar", n: 1 }] },
  { id: "recipe_home_sapphire_amulet", name: "Sapphire Amulet", out: "trk_home_sapphire_amulet", station: "base_jeweller", stationTier: 1, level: 8, inputs: [{ id: "gem_sapphire", n: 2 }, { id: "mat_silver_bar", n: 2 }] },
  { id: "recipe_home_ruby_amulet", name: "Ruby Amulet", out: "trk_home_ruby_amulet", station: "base_jeweller", stationTier: 2, level: 11, inputs: [{ id: "gem_ruby", n: 2 }, { id: "mat_gold_bar", n: 2 }] },
  { id: "recipe_home_gold_circlet", name: "Jewelled Circlet", out: "arm_home_gold_circlet", station: "base_jeweller", stationTier: 2, level: 12, inputs: [{ id: "mat_gold_bar", n: 3 }, { id: "gem_sapphire", n: 1 }, { id: "gem_ruby", n: 1 }] },
  { id: "recipe_home_ruby_blade", name: "Rubyheart Blade", out: "wpn_home_ruby_blade", station: "base_jeweller", stationTier: 2, level: 12, inputs: [{ id: "gem_ruby", n: 3 }, { id: "mat_steel", n: 3 }, { id: "mat_ember_shard", n: 2 }] },
  { id: "recipe_home_amethyst_tonic", name: "Amethyst Tonic", out: "cons_home_amethyst_tonic", station: "base_alchemy", stationTier: 1, level: 4, n: 2, inputs: [{ id: "gem_amethyst", n: 1 }, { id: "herb_marigold", n: 2 }] },
  { id: "recipe_home_ruby_elixir", name: "Ruby Elixir", out: "cons_home_ruby_elixir", station: "base_alchemy", stationTier: 2, level: 10, n: 2, inputs: [{ id: "gem_ruby", n: 1 }, { id: "herb_widowsveil", n: 2 }, { id: "cons_home_amethyst_tonic", n: 1 }] },
  { id: "recipe_home_miner_pie", name: "Miner's Pie", out: "cons_home_miner_pie", station: "base_furnace", stationTier: 1, n: 2, inputs: [{ id: "mat_wheat", n: 2 }, { id: "mat_meat", n: 1 }] },
  // SURVIVAL-01 cooking: a plain fire, a spit (campfire tier 2), and a feast baked in the furnace
  { id: "recipe_home_camp_roast", name: "Roast Meat", out: "cons_roast", station: "base_campfire", stationTier: 1, inputs: [{ id: "mat_meat", n: 1 }] },
  { id: "recipe_home_flatbread", name: "Campfire Flatbread", out: "cons_home_flatbread", station: "base_campfire", stationTier: 1, n: 2, inputs: [{ id: "mat_wheat", n: 2 }] },
  { id: "recipe_home_camp_stew", name: "Hunter's Stew", out: "cons_stew", station: "base_campfire", stationTier: 2, level: 5, inputs: [{ id: "mat_meat", n: 2 }, { id: "mat_wheat", n: 1 }, { id: "herb_marigold", n: 1 }] },
  { id: "recipe_home_spit_haunch", name: "Spit-Roast Haunch", out: "cons_home_spit_haunch", station: "base_campfire", stationTier: 2, level: 5, inputs: [{ id: "mat_boar_haunch", n: 1 }, { id: "herb_marigold", n: 1 }] },
  { id: "recipe_home_hearth_feast", name: "Hearthkeeper's Feast", out: "cons_home_hearth_feast", station: "base_furnace", stationTier: 2, level: 8, inputs: [{ id: "mat_boar_haunch", n: 1 }, { id: "mat_meat", n: 2 }, { id: "mat_wheat", n: 2 }, { id: "herb_marigold", n: 2 }] },
];

export const RECIPES: RecipeDef[] = [
  { id: "recipe_graveiron_sword", name: "Grave Iron Sword", out: "wpn_graveiron_sword", station: "blacksmith", level: 14, inputs: [{ id: "mat_grave_iron", n: 4 }, { id: "mat_black_iron", n: 2 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_graveiron_axe", name: "Grave Iron Axe", out: "wpn_graveiron_axe", station: "blacksmith", level: 14, inputs: [{ id: "mat_grave_iron", n: 4 }, { id: "mat_black_iron", n: 2 }, { id: "mat_wood", n: 2 }] },
  { id: "recipe_gi_head", name: "Grave Iron Helm", out: "arm_gi_head", station: "armourer", level: 14, inputs: [{ id: "mat_grave_iron", n: 3 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_gi_chest", name: "Grave Iron Hauberk", out: "arm_gi_chest", station: "armourer", level: 14, inputs: [{ id: "mat_grave_iron", n: 5 }, { id: "mat_leather", n: 2 }] },
  { id: "recipe_gi_hands", name: "Grave Iron Gauntlets", out: "arm_gi_hands", station: "armourer", level: 14, inputs: [{ id: "mat_grave_iron", n: 2 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_gi_legs", name: "Grave Iron Greaves", out: "arm_gi_legs", station: "armourer", level: 14, inputs: [{ id: "mat_grave_iron", n: 4 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_gi_feet", name: "Grave Iron Sabatons", out: "arm_gi_feet", station: "armourer", level: 14, inputs: [{ id: "mat_grave_iron", n: 2 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_last_rites", name: "Last Rites Draught", out: "cons_last_rites", station: "alchemist", level: 14, inputs: [{ id: "cons_greater_draught", n: 1 }, { id: "mat_grave_dust", n: 2 }, { id: "mat_tallow", n: 1 }] },
  // by hand
  { id: "recipe_stone_knife", name: "Stone Knife", out: "wpn_stone_knife", station: "hand", inputs: [{ id: "mat_flint", n: 2 }, { id: "mat_wood", n: 1 }] },
  { id: "recipe_bandage", name: "Bandage", out: "cons_bandage", station: "hand", inputs: [{ id: "mat_fibre", n: 2 }] },
  // Hearthfen workbench
  { id: "recipe_stump_shield", name: "Stump Shield", out: "arm_stump_shield", station: "bench", inputs: [{ id: "mat_wood", n: 3 }, { id: "mat_fibre", n: 1 }] },
  { id: "recipe_stone_pick", name: "Stone Pick", out: "wpn_stone_pick", station: "bench", inputs: [{ id: "mat_flint", n: 3 }, { id: "mat_wood", n: 2 }, { id: "mat_fibre", n: 1 }] },
  { id: "recipe_leather_head", name: "Leather Cap", out: "arm_leather_head", station: "bench", level: 2, inputs: [{ id: "mat_leather", n: 2 }, { id: "mat_fibre", n: 1 }] },
  { id: "recipe_leather_chest", name: "Leather Jerkin", out: "arm_leather_chest", station: "bench", level: 2, inputs: [{ id: "mat_leather", n: 4 }, { id: "mat_fibre", n: 2 }] },
  { id: "recipe_leather_hands", name: "Leather Gloves", out: "arm_leather_hands", station: "bench", level: 2, inputs: [{ id: "mat_leather", n: 1 }, { id: "mat_fibre", n: 1 }] },
  { id: "recipe_leather_legs", name: "Leather Trousers", out: "arm_leather_legs", station: "bench", level: 2, inputs: [{ id: "mat_leather", n: 3 }, { id: "mat_fibre", n: 1 }] },
  { id: "recipe_leather_feet", name: "Leather Boots", out: "arm_leather_feet", station: "bench", level: 2, inputs: [{ id: "mat_leather", n: 1 }, { id: "mat_bone", n: 1 }] },
  // forges (Hearthfen and Holt's)
  { id: "recipe_copper_sword", name: "Copper Sword", out: "wpn_copper_sword", station: "forge", level: 3, inputs: [{ id: "mat_copper", n: 5 }, { id: "mat_wood", n: 1 }, { id: "mat_flint", n: 1 }] },
  { id: "recipe_copper_pick", name: "Copper Pick", out: "wpn_copper_pick", station: "forge", level: 2, inputs: [{ id: "mat_copper", n: 4 }, { id: "mat_wood", n: 2 }, { id: "wpn_stone_pick", n: 1 }] },
  { id: "recipe_iron_sword", name: "Iron Sword", out: "wpn_iron_sword", station: "forge", level: 5, inputs: [{ id: "mat_iron", n: 3 }, { id: "mat_leather", n: 1 }, { id: "mat_wood", n: 1 }] },
  { id: "recipe_iron_pick", name: "Iron Pick", out: "wpn_iron_pick", station: "forge", level: 5, inputs: [{ id: "mat_iron", n: 3 }, { id: "mat_wood", n: 2 }] },
  // Holt, the blacksmith of Harrenvale
  { id: "recipe_steel", name: "Steel Ingot", out: "mat_steel", station: "blacksmith", level: 6, inputs: [{ id: "mat_iron", n: 2 }, { id: "mat_coal", n: 1 }] },
  { id: "recipe_iron_axe", name: "Iron Axe", out: "wpn_iron_axe", station: "blacksmith", level: 5, inputs: [{ id: "mat_iron", n: 4 }, { id: "mat_wood", n: 2 }] },
  { id: "recipe_iron_mace", name: "Iron Mace", out: "wpn_iron_mace", station: "blacksmith", level: 5, inputs: [{ id: "mat_iron", n: 4 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_iron_spear", name: "Iron Spear", out: "wpn_iron_spear", station: "blacksmith", level: 5, inputs: [{ id: "mat_iron", n: 2 }, { id: "mat_wood", n: 3 }] },
  { id: "recipe_steel_sword", name: "Steel Sword", out: "wpn_steel_sword", station: "blacksmith", level: 7, inputs: [{ id: "mat_steel", n: 3 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_steel_dagger", name: "Steel Dagger", out: "wpn_steel_dagger", station: "blacksmith", level: 7, inputs: [{ id: "mat_steel", n: 2 }, { id: "mat_bone", n: 1 }] },
  { id: "recipe_steel_greatsword", name: "Steel Greatsword", out: "wpn_steel_greatsword", station: "blacksmith", level: 7, inputs: [{ id: "mat_steel", n: 5 }, { id: "mat_leather", n: 2 }] },
  { id: "recipe_heartwood_axe", name: "Heartwood Hatchet", out: "wpn_heartwood_axe", station: "blacksmith", level: 5, inputs: [{ id: "mat_bram_heartwood", n: 1 }, { id: "mat_iron", n: 2 }, { id: "mat_wood", n: 2 }] },
  { id: "recipe_crownbreaker_axe", name: "Crownbreaker Axe", out: "wpn_crownbreaker_axe", station: "blacksmith", level: 14, inputs: [{ id: "mat_king_marrow", n: 1 }, { id: "mat_black_iron", n: 3 }, { id: "mat_grave_dust", n: 2 }] },
  { id: "recipe_fangbreaker", name: "Fangbreaker Pickaxe", out: "wpn_fangbreaker", station: "blacksmith", level: 7, inputs: [{ id: "mat_boe_fang", n: 1 }, { id: "mat_steel", n: 2 }, { id: "mat_wood", n: 2 }] },
  { id: "recipe_blackiron_sword", name: "Black Iron Sword", out: "wpn_blackiron_sword", station: "blacksmith", level: 10, inputs: [{ id: "mat_black_iron", n: 4 }, { id: "mat_steel", n: 2 }, { id: "mat_leather", n: 1 }] },
  // Brannoc, the armourer
  { id: "recipe_iron_shield", name: "Iron Heater Shield", out: "arm_iron_shield", station: "armourer", level: 5, inputs: [{ id: "mat_iron", n: 3 }, { id: "mat_wood", n: 2 }] },
  { id: "recipe_steel_kite", name: "Steel Kite Shield", out: "arm_steel_kite", station: "armourer", level: 7, inputs: [{ id: "mat_steel", n: 3 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_iron_head", name: "Iron Helm", out: "arm_iron_head", station: "armourer", level: 5, inputs: [{ id: "mat_iron", n: 2 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_iron_chest", name: "Iron Mail", out: "arm_iron_chest", station: "armourer", level: 5, inputs: [{ id: "mat_iron", n: 5 }, { id: "mat_leather", n: 2 }] },
  { id: "recipe_iron_hands", name: "Iron Gauntlets", out: "arm_iron_hands", station: "armourer", level: 5, inputs: [{ id: "mat_iron", n: 1 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_iron_legs", name: "Iron Greaves", out: "arm_iron_legs", station: "armourer", level: 5, inputs: [{ id: "mat_iron", n: 3 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_iron_feet", name: "Iron Boots", out: "arm_iron_feet", station: "armourer", level: 5, inputs: [{ id: "mat_iron", n: 2 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_steel_head", name: "Steel Helm", out: "arm_steel_head", station: "armourer", level: 7, inputs: [{ id: "mat_steel", n: 2 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_steel_chest", name: "Steel Cuirass", out: "arm_steel_chest", station: "armourer", level: 7, inputs: [{ id: "mat_steel", n: 4 }, { id: "mat_leather", n: 2 }] },
  { id: "recipe_steel_hands", name: "Steel Gauntlets", out: "arm_steel_hands", station: "armourer", level: 7, inputs: [{ id: "mat_steel", n: 1 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_steel_legs", name: "Steel Legplates", out: "arm_steel_legs", station: "armourer", level: 7, inputs: [{ id: "mat_steel", n: 3 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_steel_feet", name: "Steel Sabatons", out: "arm_steel_feet", station: "armourer", level: 7, inputs: [{ id: "mat_steel", n: 2 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_hound_head", name: "Houndhide Hood", out: "arm_hound_head", station: "armourer", level: 7, inputs: [{ id: "mat_hound_hide", n: 2 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_hound_chest", name: "Houndhide Coat", out: "arm_hound_chest", station: "armourer", level: 7, inputs: [{ id: "mat_hound_hide", n: 4 }, { id: "mat_steel", n: 1 }] },
  { id: "recipe_hound_hands", name: "Houndhide Grips", out: "arm_hound_hands", station: "armourer", level: 7, inputs: [{ id: "mat_hound_hide", n: 1 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_hound_legs", name: "Houndhide Leggings", out: "arm_hound_legs", station: "armourer", level: 7, inputs: [{ id: "mat_hound_hide", n: 3 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_hound_feet", name: "Houndhide Boots", out: "arm_hound_feet", station: "armourer", level: 7, inputs: [{ id: "mat_hound_hide", n: 1 }, { id: "mat_bone", n: 2 }] },
  // alchemy
  { id: "recipe_draught", name: "Healing Draught", out: "cons_draught", station: "alchemist", inputs: [{ id: "herb_marigold", n: 3 }] },
  { id: "recipe_greater_draught", name: "Greater Draught", out: "cons_greater_draught", station: "alchemist", level: 8, inputs: [{ id: "cons_draught", n: 1 }, { id: "herb_widowsveil", n: 2 }] },
  { id: "recipe_rot_tonic", name: "Rot Tonic", out: "cons_rot_tonic", station: "alchemist", level: 8, inputs: [{ id: "herb_rotcap", n: 2 }, { id: "herb_marigold", n: 1 }] },
  // enchanting
  { id: "recipe_ash_staff", name: "Ash Staff", out: "wpn_ash_staff", station: "bench", level: 3, inputs: [{ id: "mat_wood", n: 4 }, { id: "mat_flint", n: 1 }] },
  { id: "recipe_oak_staff", name: "Oak Staff", out: "wpn_oak_staff", station: "bench", level: 6, inputs: [{ id: "mat_oak", n: 4 }, { id: "mat_copper", n: 2 }] },
  { id: "recipe_ironwood_staff", name: "Ironwood Staff", out: "wpn_ironwood_staff", station: "enchanter", level: 9, inputs: [{ id: "mat_ironwood", n: 4 }, { id: "mat_ember_shard", n: 1 }, { id: "mat_silver", n: 2 }] },
  { id: "recipe_amethyst_staff", name: "Amethyst Staff", out: "wpn_amethyst_staff", station: "enchanter", level: 12, inputs: [{ id: "mat_ironwood", n: 3 }, { id: "gem_amethyst", n: 1 }, { id: "mat_ember_shard", n: 3 }, { id: "mat_gold", n: 2 }] },
  { id: "recipe_grave_staff", name: "Grave Iron Staff", out: "wpn_grave_staff", station: "enchanter", level: 15, inputs: [{ id: "mat_grave_iron", n: 3 }, { id: "gem_ruby", n: 1 }, { id: "mat_ember_shard", n: 4 }, { id: "mat_grave_dust", n: 3 }] },
  { id: "recipe_ember_shard", name: "Ember Shard", out: "mat_ember_shard", station: "enchanter", level: 8, inputs: [{ id: "mat_coal", n: 3 }, { id: "herb_marigold", n: 2 }] },
  { id: "recipe_ember_sword", name: "Emberforged Sword", out: "wpn_ember_sword", station: "enchanter", level: 9, inputs: [{ id: "wpn_steel_sword", n: 1 }, { id: "mat_ember_shard", n: 3 }] },
  // the archer's path: hunting bow at a bench, each later bow reworked from the one before
  { id: "recipe_hunting_bow", name: "Hunting Bow", out: "wpn_hunting_bow", station: "bench", level: 2, inputs: [{ id: "mat_wood", n: 3 }, { id: "mat_fibre", n: 3 }] },
  { id: "recipe_oak_longbow", name: "Oak Longbow", out: "wpn_oak_longbow", station: "bench", level: 4, inputs: [{ id: "wpn_hunting_bow", n: 1 }, { id: "mat_oak", n: 3 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_horn_recurve", name: "Horn Recurve", out: "wpn_horn_recurve", station: "bench", level: 6, inputs: [{ id: "wpn_oak_longbow", n: 1 }, { id: "mat_bone", n: 4 }, { id: "mat_hound_hide", n: 1 }] },
  { id: "recipe_ironwood_warbow", name: "Ironwood Warbow", out: "wpn_ironwood_warbow", station: "bench", level: 8, inputs: [{ id: "wpn_horn_recurve", n: 1 }, { id: "mat_ironwood", n: 3 }, { id: "mat_steel", n: 1 }] },
  { id: "recipe_ember_bow", name: "Emberstring Bow", out: "wpn_ember_bow", station: "enchanter", level: 10, inputs: [{ id: "wpn_ironwood_warbow", n: 1 }, { id: "mat_ember_shard", n: 3 }] },
  // cooking
  { id: "recipe_bread", name: "Harrenvale Loaf", out: "cons_bread", station: "cook", inputs: [{ id: "mat_wheat", n: 3 }] },
  { id: "recipe_roast", name: "Roast Meat", out: "cons_roast", station: "cook", inputs: [{ id: "mat_meat", n: 1 }] },
  { id: "recipe_stew", name: "Hunter's Stew", out: "cons_stew", station: "cook", level: 5, inputs: [{ id: "mat_meat", n: 2 }, { id: "mat_wheat", n: 1 }, { id: "herb_marigold", n: 1 }] },
  { id: "recipe_steel_spear", name: "Steel Pike", out: "wpn_steel_spear", station: "blacksmith", level: 7, inputs: [{ id: "mat_steel", n: 3 }, { id: "mat_wood", n: 3 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_blackiron_mace", name: "Black Iron Mace", out: "wpn_blackiron_mace", station: "blacksmith", level: 10, inputs: [{ id: "mat_black_iron", n: 4 }, { id: "mat_steel", n: 2 }, { id: "mat_wood", n: 1 }] },
  { id: "recipe_graveiron_dagger", name: "Grave Iron Dirk", out: "wpn_graveiron_dagger", station: "blacksmith", level: 14, inputs: [{ id: "mat_grave_iron", n: 3 }, { id: "mat_black_iron", n: 1 }, { id: "mat_bone", n: 2 }] },
  { id: "recipe_gi_shield", name: "Grave Iron Ward", out: "arm_gi_shield", station: "armourer", level: 14, inputs: [{ id: "mat_grave_iron", n: 4 }, { id: "mat_black_iron", n: 1 }, { id: "mat_leather", n: 2 }] },
  // the hunt (SURVIVAL-HUNT-01): bone and hide from game, used at any cooking fire and the workbench
  { id: "recipe_bone_broth", name: "Bone Broth", out: "cons_bone_broth", station: "cook", inputs: [{ id: "mat_bone", n: 2 }, { id: "mat_meat", n: 1 }] },
  { id: "recipe_hunter_bracers", name: "Bone-Studded Bracers", out: "arm_hunter_hands", station: "bench", inputs: [{ id: "mat_leather", n: 2 }, { id: "mat_bone", n: 3 }] },
  { id: "recipe_meat_skewer", name: "Herbed Meat Skewer", out: "cons_meat_skewer", station: "cook", inputs: [{ id: "mat_meat", n: 1 }, { id: "herb_marigold", n: 1 }] },
  { id: "recipe_jerky", name: "Smoked Jerky", out: "cons_jerky", n: 3, station: "cook", inputs: [{ id: "mat_meat", n: 2 }] },
  { id: "recipe_marrow_pie", name: "Marrow Pie", out: "cons_marrow_pie", station: "cook", inputs: [{ id: "mat_meat", n: 1 }, { id: "mat_bone", n: 1 }, { id: "mat_wheat", n: 2 }] },
  { id: "recipe_stone_hatchet", name: "Stone Hatchet", out: "wpn_stone_hatchet", station: "bench", inputs: [{ id: "mat_flint", n: 2 }, { id: "mat_wood", n: 2 }, { id: "mat_fibre", n: 1 }] },
  { id: "recipe_oak_shield", name: "Oak Round Shield", out: "arm_oak_shield", station: "bench", inputs: [{ id: "mat_oak", n: 3 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_ironwood_spear", name: "Ironwood Spear", out: "wpn_ironwood_spear", station: "blacksmith", inputs: [{ id: "mat_ironwood", n: 3 }, { id: "mat_iron", n: 2 }] },
  { id: "recipe_boar_roast", name: "Herbed Boar Roast", out: "cons_boar_roast", station: "cook", level: 5, inputs: [{ id: "mat_boar_haunch", n: 1 }, { id: "mat_wheat", n: 2 }, { id: "herb_marigold", n: 2 }] },
  // PROG-02: the deep tiers. The picks want a boss trophy; every tier's metal is mined, not bought
  { id: "recipe_pearlbreaker_pick", name: "Pearlbreaker Pick", out: "wpn_pearlbreaker_pick", station: "blacksmith", level: 22, inputs: [{ id: "mat_grave_iron", n: 6 }, { id: "mat_sump_pearl", n: 1 }, { id: "mat_wood", n: 2 }] },
  { id: "recipe_moonsilver_pick", name: "Moonsilver Pick", out: "wpn_moonsilver_pick", station: "blacksmith", level: 32, inputs: [{ id: "mat_moonsilver", n: 6 }, { id: "mat_wyrm_scale", n: 1 }, { id: "mat_wood", n: 2 }] },
  { id: "recipe_ashsteel_pick", name: "Ashsteel Pick", out: "wpn_ashsteel_pick", station: "blacksmith", level: 44, inputs: [{ id: "mat_ashsteel", n: 6 }, { id: "mat_hydra_heart", n: 1 }, { id: "mat_wood", n: 2 }] },
  { id: "recipe_moonsilver_sword", name: "Moonsilver Sword", out: "wpn_moonsilver_sword", station: "blacksmith", level: 24, inputs: [{ id: "mat_moonsilver", n: 5 }, { id: "mat_leather", n: 2 }] },
  { id: "recipe_moonsilver_greatsword", name: "Moonsilver Greatsword", out: "wpn_moonsilver_greatsword", station: "blacksmith", level: 25, inputs: [{ id: "mat_moonsilver", n: 7 }, { id: "mat_leather", n: 2 }] },
  { id: "recipe_moonsilver_axe", name: "Moonsilver Axe", out: "wpn_moonsilver_axe", station: "blacksmith", level: 24, inputs: [{ id: "mat_moonsilver", n: 5 }, { id: "mat_wood", n: 3 }] },
  { id: "recipe_moonsilver_hammer", name: "Moonsilver Warhammer", out: "wpn_moonsilver_hammer", station: "blacksmith", level: 25, inputs: [{ id: "mat_moonsilver", n: 6 }, { id: "mat_wood", n: 3 }] },
  { id: "recipe_moonsilver_spear", name: "Moonsilver Spear", out: "wpn_moonsilver_spear", station: "blacksmith", level: 24, inputs: [{ id: "mat_moonsilver", n: 4 }, { id: "mat_wood", n: 4 }] },
  { id: "recipe_moonsilver_bow", name: "Moonsilver Bow", out: "wpn_moonsilver_bow", station: "bench", level: 25, inputs: [{ id: "wpn_ember_bow", n: 1 }, { id: "mat_moonsilver", n: 3 }, { id: "mat_chitin", n: 3 }, { id: "mat_brood_silk", n: 1 }] },
  { id: "recipe_ashsteel_sword", name: "Ashsteel Sword", out: "wpn_ashsteel_sword", station: "blacksmith", level: 34, inputs: [{ id: "mat_ashsteel", n: 5 }, { id: "mat_leather", n: 2 }] },
  { id: "recipe_ashsteel_greatsword", name: "Ashsteel Greatsword", out: "wpn_ashsteel_greatsword", station: "blacksmith", level: 35, inputs: [{ id: "mat_ashsteel", n: 7 }, { id: "mat_leather", n: 2 }, { id: "mat_tusk_ivory", n: 1 }] },
  { id: "recipe_ashsteel_axe", name: "Ashsteel Axe", out: "wpn_ashsteel_axe", station: "blacksmith", level: 34, inputs: [{ id: "mat_ashsteel", n: 5 }, { id: "mat_wood", n: 3 }] },
  { id: "recipe_ashsteel_hammer", name: "Ashsteel Warhammer", out: "wpn_ashsteel_hammer", station: "blacksmith", level: 35, inputs: [{ id: "mat_ashsteel", n: 6 }, { id: "mat_wood", n: 3 }, { id: "mat_tusk_ivory", n: 1 }] },
  { id: "recipe_ashsteel_spear", name: "Ashsteel Spear", out: "wpn_ashsteel_spear", station: "blacksmith", level: 34, inputs: [{ id: "mat_ashsteel", n: 4 }, { id: "mat_wood", n: 4 }] },
  { id: "recipe_ashsteel_bow", name: "Ashsteel Bow", out: "wpn_ashsteel_bow", station: "bench", level: 35, inputs: [{ id: "wpn_moonsilver_bow", n: 1 }, { id: "mat_ashsteel", n: 3 }, { id: "mat_warg_pelt", n: 2 }] },
  { id: "recipe_veyrite_sword", name: "Veyrite Sword", out: "wpn_veyrite_sword", station: "blacksmith", level: 46, inputs: [{ id: "mat_veyrite", n: 5 }, { id: "mat_leather", n: 2 }] },
  { id: "recipe_veyrite_greatsword", name: "Veyrite Greatsword", out: "wpn_veyrite_greatsword", station: "blacksmith", level: 47, inputs: [{ id: "mat_veyrite", n: 7 }, { id: "mat_leather", n: 2 }] },
  { id: "recipe_veyrite_axe", name: "Veyrite Axe", out: "wpn_veyrite_axe", station: "blacksmith", level: 46, inputs: [{ id: "mat_veyrite", n: 5 }, { id: "mat_wood", n: 3 }] },
  { id: "recipe_veyrite_hammer", name: "Veyrite Warhammer", out: "wpn_veyrite_hammer", station: "blacksmith", level: 47, inputs: [{ id: "mat_veyrite", n: 6 }, { id: "mat_wood", n: 3 }] },
  { id: "recipe_veyrite_spear", name: "Veyrite Spear", out: "wpn_veyrite_spear", station: "blacksmith", level: 46, inputs: [{ id: "mat_veyrite", n: 4 }, { id: "mat_wood", n: 4 }] },
  { id: "recipe_veyrite_bow", name: "Veyrite Bow", out: "wpn_veyrite_bow", station: "bench", level: 47, inputs: [{ id: "wpn_ashsteel_bow", n: 1 }, { id: "mat_veyrite", n: 3 }, { id: "mat_ooze_gel", n: 3 }] },
  { id: "recipe_moon_head", name: "Moonsilver Helm", out: "arm_moon_head", station: "armourer", level: 25, inputs: [{ id: "mat_moonsilver", n: 3 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_moon_chest", name: "Moonsilver Chest", out: "arm_moon_chest", station: "armourer", level: 25, inputs: [{ id: "mat_moonsilver", n: 5 }, { id: "mat_leather", n: 1 }, { id: "mat_brood_silk", n: 1 }] },
  { id: "recipe_moon_hands", name: "Moonsilver Gauntlets", out: "arm_moon_hands", station: "armourer", level: 25, inputs: [{ id: "mat_moonsilver", n: 2 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_moon_legs", name: "Moonsilver Greaves", out: "arm_moon_legs", station: "armourer", level: 25, inputs: [{ id: "mat_moonsilver", n: 4 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_moon_feet", name: "Moonsilver Sabatons", out: "arm_moon_feet", station: "armourer", level: 25, inputs: [{ id: "mat_moonsilver", n: 2 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_ash_head", name: "Ashsteel Helm", out: "arm_ash_head", station: "armourer", level: 35, inputs: [{ id: "mat_ashsteel", n: 3 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_ash_chest", name: "Ashsteel Chest", out: "arm_ash_chest", station: "armourer", level: 35, inputs: [{ id: "mat_ashsteel", n: 5 }, { id: "mat_leather", n: 1 }, { id: "mat_warg_pelt", n: 2 }] },
  { id: "recipe_ash_hands", name: "Ashsteel Gauntlets", out: "arm_ash_hands", station: "armourer", level: 35, inputs: [{ id: "mat_ashsteel", n: 2 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_ash_legs", name: "Ashsteel Greaves", out: "arm_ash_legs", station: "armourer", level: 35, inputs: [{ id: "mat_ashsteel", n: 4 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_ash_feet", name: "Ashsteel Sabatons", out: "arm_ash_feet", station: "armourer", level: 35, inputs: [{ id: "mat_ashsteel", n: 2 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_veyr_head", name: "Veyrite Helm", out: "arm_veyr_head", station: "armourer", level: 47, inputs: [{ id: "mat_veyrite", n: 3 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_veyr_chest", name: "Veyrite Chest", out: "arm_veyr_chest", station: "armourer", level: 47, inputs: [{ id: "mat_veyrite", n: 5 }, { id: "mat_leather", n: 1 }, { id: "mat_ooze_gel", n: 2 }] },
  { id: "recipe_veyr_hands", name: "Veyrite Gauntlets", out: "arm_veyr_hands", station: "armourer", level: 47, inputs: [{ id: "mat_veyrite", n: 2 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_veyr_legs", name: "Veyrite Greaves", out: "arm_veyr_legs", station: "armourer", level: 47, inputs: [{ id: "mat_veyrite", n: 4 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_veyr_feet", name: "Veyrite Sabatons", out: "arm_veyr_feet", station: "armourer", level: 47, inputs: [{ id: "mat_veyrite", n: 2 }, { id: "mat_leather", n: 1 }] },
  { id: "recipe_bear_head", name: "Bearhide Helm", out: "arm_bear_head", station: "armourer", level: 7, inputs: [{ id: "mat_bear_pelt", n: 1 }, { id: "mat_leather", n: 3 }] },
  { id: "recipe_bear_chest", name: "Bearhide Chest", out: "arm_bear_chest", station: "armourer", level: 7, inputs: [{ id: "mat_bear_pelt", n: 1 }, { id: "mat_leather", n: 5 }] },
  { id: "recipe_bear_hands", name: "Bearhide Gauntlets", out: "arm_bear_hands", station: "armourer", level: 7, inputs: [{ id: "mat_bear_pelt", n: 1 }, { id: "mat_leather", n: 2 }] },
  { id: "recipe_bear_legs", name: "Bearhide Greaves", out: "arm_bear_legs", station: "armourer", level: 7, inputs: [{ id: "mat_bear_pelt", n: 1 }, { id: "mat_leather", n: 4 }] },
  { id: "recipe_bear_feet", name: "Bearhide Sabatons", out: "arm_bear_feet", station: "armourer", level: 7, inputs: [{ id: "mat_bear_pelt", n: 1 }, { id: "mat_leather", n: 2 }] },
];

export const DESCRIPTIONS: Record<string, string> = {
  mat_grave_iron: "Iron from the dead river's ribs. Cold in the hand, colder in a wound.",
  mat_grave_dust: "What is left when the naming is forgotten.",
  mat_tallow: "Candle fat. The priests trade it for anything.",
  mat_ruined_banner: "A standard of a kingdom nobody remembers. The thread is still gold.",
  cons_last_rites: "Restores 160 health. Tastes of smoke and myrrh.",
  wpn_graveiron_sword: "A long, cold blade. Undead hesitate before it.",
  wpn_graveiron_axe: "Heavy enough to end an argument with a skeleton.",
  wpn_grave_blade: "The Grave King's own blade. It drinks what it cuts.",
  wpn_soulbreaker_pick: "A pick with a priest's blessing on the haft. Grave iron splits under it.",
  key_crown_shard: "A shard of the Grave King's crown. It points south-west, toward the salt road.",
  arm_gi_head: "A grave iron helm with a narrow slit.",
  arm_gi_chest: "Grave iron rings over black cloth.",
  arm_gi_hands: "Gauntlets that never warm.",
  arm_gi_legs: "Grave iron greaves, scored by bone blades.",
  arm_gi_feet: "Sabatons that leave no print in ash.",
  coin_crown: "The King's silver. Harrenvale's shops take it; so does everyone else.",
  wpn_fists: "Knuckles. Better than nothing, barely.",
  mat_wood: "Seasoned limb wood.",
  mat_flint: "Creek flint. Knaps to an edge.",
  mat_fibre: "Flax and nettle, twisted.",
  mat_stone: "Field stone.",
  mat_bone: "Wolf bone. Corrin buys it.",
  mat_leather: "Rough hide.",
  mat_copper: "Creek copper, green at the edges.",
  mat_iron: "Iron the seal kept from you.",
  mat_coal: "Kingdom coal from the quarry seams. Steel wants it.",
  mat_steel: "Iron and coal, folded at Holt's anvil.",
  mat_wheat: "Kingdom wheat. Bread, if you have a fire.",
  mat_meat: "Raw. Cook it first: it barely fills you as it is.",
  mat_hound_hide: "Black, thick, still smells of the kennel.",
  mat_bram_heartwood: "A knot of the Warden's own heartwood, still warm. A smith could haft a hatchet from it.",
  mat_king_marrow: "Marrow from the Grave King's thigh, black and cold. It makes a blade of iron remember a crown.",
  wpn_heartwood_axe: "A hatchet hafted in Bram's heartwood. The grain runs with the swing.",
  wpn_crownbreaker_axe: "Grave iron folded round the king's marrow. It splits crowns, and what wears them.",
  mat_boe_fang: "Boe's baby tooth, the size of a thumb. Holt says it would make a pick that bites black iron.",
  mat_black_iron: "The Keep's iron. It drinks the light.",
  mat_ember_shard: "A coal that remembers Ember. The enchanter can set it into steel.",
  herb_marigold: "Orange and bitter. The infirmary boils it.",
  herb_rotcap: "A mushroom that only grows on things that drowned.",
  herb_widowsveil: "Pale fronds from the witch pools. Strong medicine, if you survive picking it.",
  wpn_stone_knife: "Flint on a stick. Fast and honest.",
  wpn_stone_pick: "Breaks copper loose.",
  wpn_copper_pick: "A better pick. Still not enough for iron.",
  wpn_copper_sword: "Mara's work. Longer reach, harder hits.",
  wpn_iron_sword: "Grey, heavy, and yours.",
  wpn_iron_pick: "Iron on iron. Breaks the kingdom's quarry seams.",
  wpn_iron_axe: "A woodsman's head on a soldier's haft.",
  wpn_iron_mace: "Flanged. Makes armour a problem for the wearer.",
  wpn_iron_spear: "Ash shaft, iron leaf. Keeps teeth away.",
  wpn_steel_sword: "Holt's best plain blade. It sings a clean note.",
  wpn_hunting_bow: "Wood, cord, patience. The first shot is the hardest.",
  wpn_oak_longbow: "Taller than a child and twice as stubborn.",
  wpn_horn_recurve: "Bone laid on oak. It snaps back like it means it.",
  wpn_ironwood_warbow: "Drawn fully, it hums. Few arms can hold it there.",
  wpn_ember_bow: "The string glows when nocked. The arrow remembers.",
  mat_bear_pelt: "Thick enough to turn a knife. Still smells of the hollow oak.",
  mat_brood_silk: "Stronger than rope, finer than hair. It never quite stops being sticky.",
  mat_tusk_ivory: "Grey ivory, cold in the hand. The Wasteland would not let it rot.",
  mat_sump_pearl: "A grey pearl that is always a little damp.",
  mat_wyrm_scale: "Warm a week after the wyrm died. Smiths want it for the fire it holds.",
  mat_hydra_heart: "It beat three times after you cut it out. Then it stopped, and the ground did too.",
  mat_chitin: "Spider shell, hard as horn and half the weight.",
  mat_warg_pelt: "Coarse grey fur from the deep packs. It sheds heat like a hearth.",
  mat_ooze_gel: "Black and slow. It binds anything it touches to anything else.",
  mat_moonsilver: "Pale ore from the Drowned Forge. It sings when it is quenched.",
  mat_ashsteel: "Dark ore from the Wyrmgate Halls. Once hot, it will not cool.",
  mat_veyrite: "The deepest lode. It hums faintly against the palm.",
  wpn_pearlbreaker_pick: "Moonsilver set on a pearl-bone haft. It opens the deep seams.",
  wpn_moonsilver_pick: "Bright enough to see by. It bites into ashsteel.",
  wpn_ashsteel_pick: "Hot to the touch, harder than the rock. It reaches the veyrite.",
  wpn_moonsilver_sword: "A pale blade. It rings when it is drawn.",
  wpn_moonsilver_greatsword: "Long as a man and light as a sword half its size.",
  wpn_moonsilver_axe: "The edge stays bright, whatever it cuts.",
  wpn_moonsilver_hammer: "A hammer that rings like a bell on every blow.",
  wpn_moonsilver_spear: "Long reach, pale head. It catches the lamplight.",
  wpn_moonsilver_bow: "Moonsilver limbs over the old ember bow. It draws further than it should.",
  wpn_ashsteel_sword: "Dark steel with a glow in the grain. Never cold.",
  wpn_ashsteel_greatsword: "Heavy, hot and unhurried. It finishes arguments.",
  wpn_ashsteel_axe: "It bites and the wound smokes.",
  wpn_ashsteel_hammer: "Each blow leaves a scorch mark on the floor.",
  wpn_ashsteel_spear: "The point glows red in the dark.",
  wpn_ashsteel_bow: "An ashsteel warbow. The arrows leave a trail of sparks.",
  wpn_veyrite_sword: "The blade hums. It knows where to go.",
  wpn_veyrite_greatsword: "The heart of the march, made into an edge.",
  wpn_veyrite_axe: "It splits stone as easily as wood. Easier, some days.",
  wpn_veyrite_hammer: "The ground hums back when it lands.",
  wpn_veyrite_spear: "A long hum and a short end.",
  wpn_veyrite_bow: "Strung with silk from the deep. The best bow in the march.",
  wpn_ursine_maul: "The Hollow Bear's own weight, on a haft.",
  wpn_broodfang: "A spider's fang, set as a knife. It still carries venom.",
  wpn_tuskbreaker: "A grave-iron hammer with a tusk for a head.",
  wpn_tidecaller: "A spear that drips. The deep water follows it.",
  wpn_wyrmfang: "A wyrm's tooth on a hilt. It burns everything it touches.",
  wpn_manythroat: "An axe with teeth in the haft. Each cut heals the hand that swings it.",
  wpn_steel_dagger: "Quick. Very quick.",
  wpn_steel_greatsword: "Two hands, a long breath, a short argument.",
  wpn_ember_sword: "Steel with a coal set in the fuller. It never quite cools.",
  wpn_blackiron_sword: "Forged from the Keep's own iron. It hums near Finlay's men.",
  wpn_ash_staff: "A length of ash with an ember stone lashed in the crook. Ember burns a little hotter through it.",
  wpn_oak_staff: "Oak, copper-shod. The breath comes easier through it.",
  wpn_ironwood_staff: "Ironwood that will not burn, set with an ember shard. A hedge mage's staff.",
  wpn_amethyst_staff: "An amethyst in a cage of gold and ironwood. The fire it throws is violet at the heart.",
  wpn_grave_staff: "Grave iron and a ruby that was a king's. Ember leaves it twice as hot.",
  wpn_fangbreaker: "Boe's fang set in steel. It bites black iron.",
  wpn_cookie_blade: "Painted wood over brass. It hums a lullaby when it hits.",
  wpn_cookie_pick: "Brass head, nursery-red haft. It breaks iron.",
  wpn_smacko: "A fast sword with a collar-bell guard. Boe's last game, and his best.",
  wpn_finlay_longsword: "A captain's longsword, black from the hilt down. It parries before you think.",
  key_cookie_core: "A brass heart that still ticks. The Green Gate answers it.",
  key_red_collar: "Red leather, a brass tag: BOE. Elspeth will want this back.",
  arm_stump_shield: "A stump with a strap. Hold block to raise it. Block just as a blow lands to parry.",
  arm_iron_shield: "A heater shield, riveted. Holds a block longer.",
  arm_steel_kite: "Tall and tapered. A knight's shield.",
  arm_cloth: "Village wool.",
  trk_hound_bell: "A small brass bell from Boe's collar. Hounds hear it and remember being good.",
  cons_bandage: "Restores 28 health.",
  cons_draught: "Restores 60 health.",
  cons_greater_draught: "Restores 110 health.",
  cons_rot_tonic: "Restores 25 health and clears rot.",
  cons_bread: "Restores 30 health.",
  cons_home_flatbread: "Wheat pressed flat and charred on a campfire stone. Restores 18 health.",
  cons_home_spit_haunch: "Boar turned slowly over a spit with marigold. Restores 70 health and fills you well.",
  cons_home_hearth_feast: "Boar, meat, bread and herbs from the furnace. Restores 110 health and keeps you fed for a long road.",
  cons_roast: "Restores 42 health.",
  cons_stew: "Restores 75 health.",
  wpn_steel_spear: "A narrow steel point on a long ash shaft.",
  wpn_blackiron_mace: "Black iron flanges buckle the edges of a guard.",
  wpn_graveiron_dagger: "A short grave iron blade for fighting up close.",
  arm_gi_shield: "A shield of cold grave iron to match the Wasteland plate.",
  mat_boar_haunch: "A cut from a wild boar. Roast it with wheat and marigold at a cooking fire.",
  cons_boar_roast: "Restores 90 health.",
  cons_bone_broth: "Bones boiled down with a cut of meat. Restores 55 health.",
  cons_meat_skewer: "Meat and marigold on a green stick, turned over the coals. Restores 50 health.",
  cons_jerky: "Strips of game smoked hard over a campfire. Keeps for the road. Restores 30 health.",
  cons_marrow_pie: "Game, bone marrow and a wheat crust baked in the embers. Restores 65 health.",
  arm_hunter_hands: "Hide bracers set with wolf bone. Hands armour, +2 defence.",
  wpn_stone_hatchet: "Flint lashed to a short haft. Bites seasoned oak.",
  mat_oak: "Old Hearthfen oak, dry and hard. Wants a hatchet.",
  mat_ironwood: "Blackwood's dark heartwood. Only an iron axe or better will cut it.",
  arm_oak_shield: "Oak boards on a leather grip. Off-hand, +8 defence.",
  wpn_ironwood_spear: "An ironwood shaft with an iron head. Light, long and hard to break.",
};

for (const d of LIST) {
  if (DESCRIPTIONS[d.id]) continue;
  if (d.kind === "armour") DESCRIPTIONS[d.id] = `${d.slot[0].toUpperCase()}${d.slot.slice(1)} armour, +${d.defence} defence.`;
}

/** Armour set bonuses: worn pieces needed and what they grant. */
export const SET_BONUS: Record<string, { name: string; pieces: number; text: string }> = {
  hound: { name: "Pack Runner", pieces: 5, text: "Stamina returns 25% faster." },
  bk: { name: "Black Knight's Oath", pieces: 5, text: "Hits deal 15% more, and blocking costs half the stamina." },
  // PROG-02: the numbers live in setMods below, so the bag's text and the fight read the same ones
  bear: { name: "Thick Hide", pieces: 5, text: "30 more health." },
  moon: { name: "Moonward", pieces: 5, text: "Stamina returns 20% faster, and blocking costs 25% less stamina." },
  ash: { name: "Ashen Fury", pieces: 5, text: "Hits deal 12% more, and blows that reach you deal 6% less." },
  veyr: { name: "Heartbeat", pieces: 5, text: "Hits deal 10% more, blows that reach you deal 10% less, and each kill restores 10 health." },
};

/** PROG-02: what the newer set bonuses do, by set worn in full. The older sets (hound, bk) keep their own code in Game.ts. */
export function setMods(worn: (set: string) => boolean) {
  const m = { dmg: 1, taken: 1, hp: 0, stamRegen: 1, blockCost: 1, killHeal: 0 };
  if (worn("bear")) m.hp += 30;
  if (worn("moon")) { m.stamRegen *= 1.2; m.blockCost *= 0.75; }
  if (worn("ash")) { m.dmg *= 1.12; m.taken *= 0.94; }
  if (worn("veyr")) { m.dmg *= 1.1; m.taken *= 0.9; m.killHeal += 10; }
  return m;
}

/**
 * Modifiers: one per piece of gear. Smiths and armourers sometimes turn out a better piece than
 * the recipe promised (a quarter of the time); the enchanter sets the one you choose, for a price,
 * replacing any it had. Uniques (soulbound) keep their own rule and take none. Shared with the server.
 */
export type ModDef = { id: string; name: string; suffix?: boolean; on: "weapon" | "armour"; dmg?: number; stam?: number; def?: number; regen?: number; text: string; cost: [string, number][] };
export const MODIFIERS: Record<string, ModDef> = {
  keen: { id: "keen", name: "Keen", on: "weapon", dmg: 0.1, text: "+10% damage", cost: [["mat_ember_shard", 1], ["mat_steel", 1]] },
  heavy: { id: "heavy", name: "Heavy", on: "weapon", dmg: 0.18, stam: 0.12, text: "+18% damage; swings cost 12% more stamina", cost: [["mat_iron", 3], ["mat_coal", 2]] },
  balanced: { id: "balanced", name: "Balanced", on: "weapon", stam: -0.15, text: "Swings cost 15% less stamina", cost: [["mat_leather", 2], ["mat_steel", 1]] },
  sturdy: { id: "sturdy", name: "Sturdy", on: "armour", def: 2, text: "+2 defence", cost: [["mat_iron", 2], ["mat_leather", 1]] },
  fleet: { id: "fleet", name: "of the Fleet", suffix: true, on: "armour", regen: 0.1, text: "Stamina returns 10% faster", cost: [["herb_widowsveil", 2], ["mat_fibre", 3]] },
};
/** A piece's name with its modifier ("Keen Iron Sword", "Leather Boots of the Fleet"). */
export function moddedName(name: string, mod?: string | null): string {
  const m = mod ? MODIFIERS[mod] : undefined;
  return !m ? name : m.suffix ? `${name} ${m.name}` : `${m.name} ${name}`;
}
