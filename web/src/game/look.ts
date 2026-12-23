import type { ArmourLook, HumanLook } from "./engine/rig.ts";
import { heroOf } from "./heroes.ts";

/**
 * A character's appearance, as the player picks it in the creator and as the
 * realm stores it (vm_clean_look in web/server/schema.sql cleans the same
 * fields — keep the two in step: a field added here and not there is silently
 * stripped on save, and a field added there and not here never reaches the
 * model). There is deliberately no sex field: build is the only body axis.
 *
 * CHAR-HEROES: `hero` picks a character from the roster (heroes.ts); -1 or
 * absent is a look made before the roster, drawn from the other fields alone.
 * With a hero, `coat` picks one of that hero's six colours.
 */
export type Look = { body: 0 | 1 | 2; skin: number; hair: 0 | 1 | 2 | 3; hairColor: number; coat: number; beard: 0 | 1; hero?: number };

export const SKINS = [0xf0d8c0, 0xe2c0a0, 0xc8a080, 0xa07858, 0x6e4a32];
export const HAIRS = [0x2a2118, 0x5a3a22, 0x8a5a2a, 0xb89a6a, 0x9a3a22, 0xd8d0c4];
export const COATS = [0x7a6248, 0x5e6b45, 0x6a3b2a, 0x3c4458, 0x8a7a5a, 0x2e2a26];
/** the first coat as the shared archer body shows it: the green it is painted in (hero-dye.ts dyes the others on) */
export const ARCHER_GREEN = 0x44683a;
export const HAIR_STYLES = ["tied", "short", "long", "bald"] as const;
export const BODY_NAMES = ["Slight", "Average", "Broad"];

/** The look a hero starts with: their own skin and hair colour, their first colour. */
export function heroLook(index: number): Look {
  const h = heroOf(index);
  return { body: 1, skin: h?.skin ?? 1, hair: 0, hairColor: h?.hairColor ?? 1, coat: 0, beard: h && h.build.beardStyle && h.build.beardStyle !== "none" ? 1 : 0, hero: h ? index : -1 };
}

/** The procedural human the look describes, with worn armour drawn as part of the body. */
export function lookToHuman(l: Look, armour?: ArmourLook): HumanLook {
  const skin = SKINS[l.skin] ?? SKINS[1];
  const hair = HAIRS[l.hairColor] ?? HAIRS[1];
  const h = heroOf(l.hero);
  if (h) {
    const colour = h.colours[l.coat] ?? h.colours[0];
    const { coat, ...build } = h.build;
    const out: HumanLook = { ...build, roster: true, models: h.models, armour, skin, hair, coat: coat ?? colour, pin: false, kit: true, belt: 0x3a2818 };
    if (h.models) out.paint = { skin: SKINS[h.skin], hair: HAIRS[h.hairColor], cloak: h.colours[0] };
    if (h.colourSlot === "cloak") out.cloak = colour;
    else if (h.colourSlot === "tabard") out.tabard = colour;
    else if (h.colourSlot === "fur") out.fur = colour;
    else if (h.colourSlot === "sash") out.sash = colour;
    return out;
  }
  return {
    archer: { coat: COATS[0], skin: SKINS[1] },
    armour,
    skin,
    hair,
    hairStyle: HAIR_STYLES[l.hair] ?? "tied",
    shirt: 0xcdbba6,
    coat: COATS[l.coat] ?? COATS[0],
    trousers: 0x3a342c,
    boots: 0x2a2420,
    frame: [0.9, 1, 1.12][l.body] ?? 1,
    height: [1.74, 1.8, 1.84][l.body] ?? 1.8,
    pin: true,
    kit: true,
    belt: 0x3c2a1c,
    // a look saved before the beard option has no key and reads as clean-shaven
    beard: l.beard === 1,
    // CHAR-HEROES: a character made before the roster keeps its own hair and coat, drawn with the
    // hero head and material
    heroic: true,
    beardStyle: l.beard === 1 ? "short" : "none",
  };
}
