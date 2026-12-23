import type { ArmourLook, HumanLook } from "./engine/rig.ts";

/**
 * A character's appearance, as the player picks it in the creator and as the
 * realm stores it (vm_clean_look in web/server/schema.sql cleans the same
 * fields — keep the two in step: a field added here and not there is silently
 * stripped on save, and a field added there and not here never reaches the
 * model). There is deliberately no sex field: build is the only body axis.
 */
export type Look = { body: 0 | 1 | 2; skin: number; hair: 0 | 1 | 2 | 3; hairColor: number; coat: number; beard: 0 | 1 };

export const SKINS = [0xf0d8c0, 0xe2c0a0, 0xc8a080, 0xa07858, 0x6e4a32];
export const HAIRS = [0x2a2118, 0x5a3a22, 0x8a5a2a, 0xb89a6a, 0x9a3a22, 0xd8d0c4];
export const COATS = [0x7a6248, 0x5e6b45, 0x6a3b2a, 0x3c4458, 0x8a7a5a, 0x2e2a26];
export const HAIR_STYLES = ["tied", "short", "long", "bald"] as const;
export const BODY_NAMES = ["Slight", "Average", "Broad"];

/** The procedural human the look describes, with worn armour drawn as part of the body. */
export function lookToHuman(l: Look, armour?: ArmourLook): HumanLook {
  return {
    armour,
    skin: SKINS[l.skin] ?? SKINS[1],
    hair: HAIRS[l.hairColor] ?? HAIRS[1],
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
  };
}
