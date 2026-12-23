import type { ArmourLook, HeroModels, HumanLook } from "./engine/rig.ts";

/**
 * CHAR-HEROES: the playable roster. A hero is an appearance only: every hero levels, equips and
 * fights the same way, wears every armour piece and holds every weapon (armour and weapons are
 * drawn on the one procedural body, hero-parts.ts and rig.ts). The look keeps the player's own
 * skin, hair colour and colour choice on top of the hero's defaults.
 *
 * Order is the save format: `Look.hero` is an index here. Append; never reorder or remove.
 */
export type Hero = {
  id: string;
  name: string;
  /** one line under the name */
  title: string;
  blurb: string;
  /** the look's defaults when this hero is chosen (indices into SKINS and HAIRS, look.ts) */
  skin: number;
  hairColor: number;
  /** six colours for the hero's main cloth (cloak, tabard, coat or robe), picked by `Look.coat` */
  colours: readonly number[];
  /** what the colours dress */
  colourSlot: "cloak" | "tabard" | "coat" | "fur" | "sash";
  build: Omit<HumanLook, "skin" | "hair" | "coat" | "shirt" | "trousers" | "boots"> & { coat?: number; trousers: number; boots: number; shirt: number };
  /**
   * CHAR-WARRIOR-01: a modelled body (CC0 humanoids pack, prepared in Blender by
   * tools/asset-pipeline/warrior) worn over the procedural rig by RealSkin, one GLB per armour weight.
   * The procedural build above stays the fallback and what the rig's sockets and collision use.
   */
  models?: HeroModels;
};

/** Which modelled body a hero wears for the armour on: plate for steel and heavier, mail for iron, else the base. */
export function heroModelUrl(models: HeroModels, armour: ArmourLook | undefined): string {
  const chest = armour?.chest;
  if (chest === "steel" || chest === "hound" || chest === "bk" || chest === "grave") return models.plate;
  if (chest === "iron") return models.mail;
  return models.base;
}

export const HEROES: readonly Hero[] = [
  {
    id: "aldric",
    name: "Aldric Thane",
    title: "The Wanderer",
    blurb: "Twenty winters on the March roads. Long-haired, scarred and patient; he has buried better men and means not to join them.",
    skin: 2,
    hairColor: 1,
    colours: [0x4a3a2a, 0x3c4a34, 0x2e3440, 0x5a2a22, 0x50483a, 0x23201c],
    colourSlot: "cloak",
    build: {
      heroic: true, frame: 1.06, height: 1.83, hairStyle: "mane", beardStyle: "full", outfit: "leathers", hood: false,
      features: { jaw: 1.12, brow: 1.2, cheek: 1.1, scar: true, eyes: 0x5a4a32 }, coat: 0x5e4630, shirt: 0xb8a68e, trousers: 0x3a3228, boots: 0x2a2018, trim: 0x9a7a44,
    },
    models: { base: "/models/shared_hero_warrior_base.glb", mail: "/models/shared_hero_warrior_mail.glb", plate: "/models/shared_hero_warrior_plate.glb" },
  },
  {
    id: "hallam",
    name: "Ser Hallam Voss",
    title: "Knight of the Ashen Seal",
    blurb: "Sworn to a seal that broke. He still wears its colours and keeps his mail bright, as if the oath might hear.",
    skin: 1,
    hairColor: 5,
    colours: [0x6a1e1e, 0x1e2e5a, 0xd8d0b8, 0x1e3a24, 0x2a2228, 0x8a6a1e],
    colourSlot: "tabard",
    build: {
      heroic: true, frame: 1.12, height: 1.86, hairStyle: "crop", beardStyle: "short", outfit: "mail",
      features: { jaw: 1.25, brow: 1.1, chin: 1.2, cheek: 0.9, eyes: 0x4a5a6a }, shirt: 0xc8b89a, trousers: 0x2e2a28, boots: 0x221c18, trim: 0xc8a050,
    },
  },
  {
    id: "corin",
    name: "Corin Vale",
    title: "The Quick Blade",
    blurb: "Light on his feet and lighter on armour. Shaved at the sides, knotted on top, a sash for every duel he has walked away from.",
    skin: 3,
    hairColor: 0,
    colours: [0x7a2a2a, 0x2a4a5a, 0x5a4a1e, 0x3a2a4a, 0x2a4a2a, 0x7a5a3a],
    colourSlot: "sash",
    build: {
      heroic: true, frame: 0.94, height: 1.78, hairStyle: "topknot", beardStyle: "stubble", outfit: "jerkin", coat: 0x4a3a2c,
      features: { jaw: 0.95, brow: 0.9, cheek: 1.15, chin: 0.9, nose: 0.95, eyes: 0x2a1e14 }, shirt: 0x9a8a72, trousers: 0x2a2622, boots: 0x231a14, trim: 0xb0904a,
    },
  },
  {
    id: "bjarke",
    name: "Bjarke Stormborn",
    title: "Raider from the Cold Coast",
    blurb: "Came south on a longship that did not go home. Braided, bearded and painted for war; he laughs before a fight and after it.",
    skin: 0,
    hairColor: 2,
    colours: [0x4a3a2a, 0x2a2622, 0x5a5048, 0x3a2a1a, 0x6a6058, 0x1e1a16],
    colourSlot: "fur",
    build: {
      heroic: true, frame: 1.18, height: 1.9, hairStyle: "braids", beardStyle: "braided", outfit: "leathers",
      features: { jaw: 1.2, brow: 1.3, cheek: 1.05, chin: 1.0, nose: 1.15, paint: 0x2a4a7a, eyes: 0x6a8aa0 }, coat: 0x4a4a52, shirt: 0x8a7a62, trousers: 0x3a3028, boots: 0x2a2018, trim: 0xc0a060,
    },
  },
  {
    id: "edric",
    name: "Edric Fenwood",
    title: "Ranger of the Mire",
    blurb: "A hood up, a bow strung and a step no one hears. He reads the marsh the way priests read the seals.",
    skin: 1,
    hairColor: 2,
    colours: [0x3a4a2e, 0x4a4434, 0x2a3430, 0x54402a, 0x3a3a3a, 0x2a2a22],
    colourSlot: "cloak",
    build: {
      heroic: true, frame: 1.0, height: 1.8, hairStyle: "short", beardStyle: "short", outfit: "leathers", hood: true,
      features: { jaw: 1.0, brow: 1.1, cheek: 1.0, chin: 1.05, nose: 1.1, eyes: 0x4a6a3a }, coat: 0x4a3e2c, shirt: 0x7a6a52, trousers: 0x343228, boots: 0x2a2218, trim: 0x8a7040,
    },
  },
  {
    id: "isolde",
    name: "Isolde of the Marches",
    title: "Sword of the Border",
    blurb: "Held the Marches gate for three days with forty spears. Fewer came home than went; she has not stopped counting.",
    skin: 1,
    hairColor: 0,
    colours: [0x6a1e22, 0x2a3a5a, 0x3a3a3a, 0x4a2a4a, 0x2a4a3a, 0xc8bca0],
    colourSlot: "cloak",
    build: {
      heroic: true, form: "lean", frame: 0.92, height: 1.74, hairStyle: "mane", beardStyle: "none", outfit: "gambeson",
      features: { jaw: 0.85, brow: 0.6, cheek: 1.15, chin: 0.8, nose: 0.85, lips: 1.25, eyes: 0x5a6a7a }, coat: 0x8a7a62, shirt: 0xc8b8a0, trousers: 0x2e2a26, boots: 0x241c16, trim: 0xc0a050,
    },
  },
  {
    id: "oswin",
    name: "Brother Oswin",
    title: "Warden of the Broken Seals",
    blurb: "A friar who traded his bell for a hammer when the seals cracked. Grey-bearded, broad as a door and gentle until he is not.",
    skin: 2,
    hairColor: 5,
    colours: [0x4a3c2a, 0x3a3a44, 0x5a4a3a, 0x2a2a2a, 0x6a5a44, 0x3a2a22],
    colourSlot: "coat",
    build: {
      heroic: true, frame: 1.16, height: 1.82, hairStyle: "bald", beardStyle: "full", outfit: "robe",
      features: { jaw: 1.1, brow: 1.4, cheek: 1.2, chin: 0.95, nose: 1.2, eyes: 0x3a2e22 }, shirt: 0x8a7a62, trousers: 0x3a3028, boots: 0x2a2018, trim: 0xb08a4a,
    },
  },
  {
    id: "ysra",
    name: "Ysra Duskmantle",
    title: "Huntress of the High Wastes",
    blurb: "Raised among the wolf-folk past the Wastes. Braided like her mothers, painted for the hunt, and never cold.",
    skin: 4,
    hairColor: 0,
    colours: [0x5a4a3a, 0x3a342e, 0x7a6a5a, 0x2a2420, 0x4a3a2a, 0xa09080],
    colourSlot: "fur",
    build: {
      heroic: true, form: "lean", frame: 0.94, height: 1.75, hairStyle: "crown", beardStyle: "none", outfit: "jerkin",
      features: { jaw: 0.88, brow: 0.65, cheek: 1.25, chin: 0.85, nose: 0.9, lips: 1.3, paint: 0xa04a22, eyes: 0x3a2a18 }, coat: 0x4a3a2c, shirt: 0x7a6650, trousers: 0x302a24, boots: 0x261e18, trim: 0xa0804a,
    },
  },
];

/** The hero for a look's index, or null for a look made before the roster (legacy). */
export function heroOf(index: number | undefined): Hero | null {
  return index != null && index >= 0 && index < HEROES.length ? HEROES[index] : null;
}

/**
 * What the picker offers: every hero with a finished modelled body, then -1, the Unmarked (the player's own build, hair,
 * beard and coat). The rest of the roster keeps its place in the save format and joins when its body is made.
 */
export const PICKABLE: readonly number[] = [...HEROES.flatMap((h, i) => (h.models ? [i] : [])), -1];
