// WEAPONS-01/02 — six Meshy weapons (CC BY 4.0, attribution in CREDITS.md) as held visuals.
// Data only. Game.ts syncGear() clones the loaded scene into the hand (the MESHY-18 pattern), so each
// model keeps its own textured material; they never go through weapons.ts wearGlb, which merges a GLB
// into one vertex-coloured mesh. Nothing here adds item ids, stats, movesets or save data.

import type { Steel } from "./surface.ts";

export const WEAPONS01_MODEL_DIR = "/models/";

/**
 * How a shipped file (handle foot on y = 0, standing along +y) sits on the held-item frame
 * (built along +y from the grip, the hand at the origin): turned by `rot` (radians, XYZ), sized by
 * `scale`, then moved by `at` (metres).
 */
export interface HeldFit {
  readonly rot: readonly [number, number, number];
  readonly at: readonly [number, number, number];
  readonly scale: number;
}

export interface Weapons01Asset {
  /** Shipped filename in web/public/models/, without .glb. */
  readonly key: string;
  readonly file: string;
  /** Triangles of the shipped file. */
  readonly tris: number;
  /** Existing items that show this model in the right hand. */
  readonly itemIds: readonly string[];
  readonly fit: HeldFit;
  readonly licence: "CC-BY-4.0" | "CC0-1.0" | "project";
  /** Which hand holds it when not the right (a bow is held in the left, the string drawn by the right). */
  readonly hand?: "L";
  /** What is painted a cold grey in its picture is a blade, and is drawn as steel (surface.ts `bareSteel`). */
  readonly steel?: Steel;
}

export const WEAPONS01: readonly Weapons01Asset[] = [
  {
    // pommel 0–0.10, grip 0.10–0.25, guard 0.25–0.40, blade to 1.00
    key: "shared_weapon_sword_longsword", file: "shared_weapon_sword_longsword.glb", tris: 2881,
    itemIds: ["wpn_iron_sword"], fit: { rot: [0, 0, 0], at: [0, -0.14, 0], scale: 1.1 }, licence: "CC-BY-4.0", steel: { light: 0.7, cold: 0.6 },
  },
  {
    // the file leans 27° towards -x with its handle foot at x = 0.2: stood upright, the shaft is on x = 0.178
    key: "shared_weapon_mace_dragon", file: "shared_weapon_mace_dragon.glb", tris: 2898,
    itemIds: ["wpn_iron_mace"], fit: { rot: [0, 0, 0], at: [0, -0.16, 0], scale: 1 }, licence: "CC-BY-4.0",
  },
  {
    // for all its name a stone pick, 0.9 m of stone across the haft: no item wears it, and the Iron Spear is the one weapons.ts builds
    key: "shared_weapon_spear_stonetipped", file: "shared_weapon_spear_stonetipped.glb", tris: 2850,
    itemIds: [], fit: { rot: [0, 0, 0], at: [0, -0.7, 0], scale: 1 }, licence: "CC-BY-4.0",
  },
] as const;

// The second trio (staged on devin/assets-01 at 2e446ea); same contract. The axe's grip was ~3 cm off-axis
// and leaned 4.3 degrees, straightened in Blender 5.3.0 (scripts/weapons01/fix_handle.py).
export const WEAPONS02: readonly Weapons01Asset[] = [
  {
    key: "shared_weapon_sword_oathblade_rusted", file: "shared_weapon_sword_oathblade_rusted.glb", tris: 2898,
    itemIds: ["wpn_steel_sword"], fit: { rot: [0, 0, 0], at: [0, -0.15, 0], scale: 1 }, licence: "CC-BY-4.0", steel: { light: 9, cold: 0.88 },
  },
  {
    // worn by no item: its paint is near black in the hand, so the Iron Axe is the forged one of play/weapons.ts for everyone
    key: "shared_tool_axe_hatchet_ironfang", file: "shared_tool_axe_hatchet_ironfang.glb", tris: 2899,
    itemIds: [], fit: { rot: [0, 0, 0], at: [0, -0.17, 0], scale: 1 }, licence: "CC-BY-4.0",
  },
  {
    key: "shared_tool_pickaxe_copperfang", file: "shared_tool_pickaxe_copperfang.glb", tris: 2901,
    itemIds: ["wpn_fangbreaker"], fit: { rot: [0, 0, 0], at: [0, -0.15, 0], scale: 1 }, licence: "CC-BY-4.0",
  },
] as const;

// BOW-STAFF-01: the bow and staff families, modelled in Blender 5.3.0 (web/scripts/weapons01/make_bow_staff.py), own work.
// Same contract; the bow is held in the left hand. The item ids are RESERVED: they are not in ITEMS yet, because every
// item id must also be seeded in web/server/seed.sql (the server lane) and the id-count guard in meshy19.wiring.test.ts.
// Until those rows land the resolver finds nothing for them and the held visuals stay dormant; the day they are added
// (family "bow" / "staff", slot "main"), Game.ts shows the models and poses the draw and cast with no further change.
export const WEAPONS03: readonly Weapons01Asset[] = [
  {
    // 1.40 m, grip 0.70 m up, belly towards +z (away from the archer)
    key: "shared_weapon_bow_hunting", file: "shared_weapon_bow_hunting.glb", tris: 268,
    itemIds: ["wpn_hunting_bow"], fit: { rot: [0, 0, 0], at: [0, -0.7, 0], scale: 1 }, licence: "project", hand: "L",
  },
  {
    // 1.70 m, grip 0.80 m up, ember stone in the crook
    key: "shared_weapon_staff_ash", file: "shared_weapon_staff_ash.glb", tris: 334,
    itemIds: ["wpn_ash_staff"], fit: { rot: [0, 0, 0], at: [0, -0.8, 0], scale: 1 }, licence: "project",
  },
] as const;

// BOW-MODELS-01: the four higher bows of the archer road, each with its own model. Quaternius bows (Medieval Weapons
// Pack, 2018, CC0 1.0) from the Veyrmarch asset library, turned onto the held contract and recoloured in Blender by
// web/scripts/weapons01/convert_library_bows.py. Held in the left hand like the hunting bow, grip halfway up.
export const WEAPONS04: readonly Weapons01Asset[] = [
  {
    // 1.70 m, plain dark wood: the longbow is the tallest
    key: "shared_weapon_bow_oak", file: "shared_weapon_bow_oak.glb", tris: 728,
    itemIds: ["wpn_oak_longbow"], fit: { rot: [0, 0, 0], at: [0, -0.85, 0], scale: 1 }, licence: "CC0-1.0", hand: "L",
  },
  {
    // 1.35 m, short and sharply recurved, pale horn limbs
    key: "shared_weapon_bow_horn", file: "shared_weapon_bow_horn.glb", tris: 664,
    itemIds: ["wpn_horn_recurve"], fit: { rot: [0, 0, 0], at: [0, -0.675, 0], scale: 1 }, licence: "CC0-1.0", hand: "L",
  },
  {
    // 1.60 m, dark iron-banded limbs
    key: "shared_weapon_bow_ironwood", file: "shared_weapon_bow_ironwood.glb", tris: 776,
    itemIds: ["wpn_ironwood_warbow"], fit: { rot: [0, 0, 0], at: [0, -0.8, 0], scale: 1 }, licence: "CC0-1.0", hand: "L",
  },
  {
    // 1.55 m, red and black limbs, the string glows like an ember
    key: "shared_weapon_bow_ember", file: "shared_weapon_bow_ember.glb", tris: 772,
    itemIds: ["wpn_ember_bow"], fit: { rot: [0, 0, 0], at: [0, -0.775, 0], scale: 1 }, licence: "CC0-1.0", hand: "L",
  },
] as const;

const HELD: readonly Weapons01Asset[] = [...WEAPONS01, ...WEAPONS02, ...WEAPONS03, ...WEAPONS04];

const BY_ITEM: ReadonlyMap<string, Weapons01Asset> = new Map(HELD.flatMap((a) => a.itemIds.map((id) => [id, a] as const)));

/** The held model Game.ts shows for an equipped main-hand item, or null. */
export function resolveWeapons01Held(item: { id: string }): Weapons01Asset | null {
  return BY_ITEM.get(item.id) ?? null;
}

export function weapons01Url(file: string): string {
  return WEAPONS01_MODEL_DIR + file;
}

/** How the blade in this file is told from its hilt, for those drawn as steel. */
export const weapons01Steel = (url: string): Steel | undefined => HELD.find((a) => weapons01Url(a.file) === url)?.steel;

/** Shipped GLB URLs whose embedded textures are KTX2: models.ts loads these through the KTX2-capable loader. */
export function weapons01Ktx2Urls(): string[] {
  return HELD.map((a) => weapons01Url(a.file));
}
