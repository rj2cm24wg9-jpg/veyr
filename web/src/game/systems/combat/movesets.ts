/**
 * MVP movesets (CB-02): what a sword, a mace and a spear each do, as data (gameplay design §13.3).
 *
 * - Values are *multipliers on the weapon's own numbers*, so weapon damage, stamina and range
 *   stats in `items.ts` are untouched (difficulty and balance stay with the item table).
 *   `AttackDef.stamina` multiplies the weapon's own light or heavy cost; `dmgMul` multiplies
 *   its strike damage; `reach` is added to the weapon's `range` (metres); `arc` is the half-angle
 *   (radians) of the hit cone.
 * - `TEMPO` is the one place seconds live for these three families: the action length and the
 *   gap before the next light can chain. Hit moments, trails and sounds still come from the
 *   clip markers (`engine/anim/markers.ts`), never from here.
 * - Dagger maps to sword, axe and greatsword to mace until CB-09..11 (§13.3). A greatsword keeps
 *   its own, larger stamina cost because the multiplier applies to its weapon's cost.
 * - Gated by `veyrmarch.ff.movesets`, on by default since it was accepted; "0" on a device brings back the old shared chain.
 */
import type { AttackDef, AttackSlot, Moveset } from "./types.ts";
import { attackFor } from "./types.ts";

export type MovesetFamily = "sword" | "mace" | "spear";

export const MOVESETS: Record<MovesetFamily, Moveset> = {
  // The default answer: even, quick, a stab to finish. Rewards a parry (riposte).
  sword: {
    light: [
      { clip: "light1", stamina: 1, dmgMul: 1, poise: 1, reach: 0.7, arc: 1.2 },
      { clip: "light2", stamina: 1, dmgMul: 1, poise: 1, reach: 0.7, arc: 1.2 },
      { clip: "light3", stamina: 1, dmgMul: 1.2, poise: 2, reach: 0.8, arc: 1.0 },
    ],
    heavy: { clip: "heavy", stamina: 1, dmgMul: 1, poise: 4, reach: 1.0, arc: 1.7 },
    special: "riposte",
  },
  // Slow, wide and heavy: breaks poise, wins against armour; costs more breath per swing.
  mace: {
    light: [
      { clip: "light1", stamina: 1.06, dmgMul: 1.1, poise: 3, reach: 0.6, arc: 1.3 },
      { clip: "light2", stamina: 1.06, dmgMul: 1.1, poise: 3, reach: 0.6, arc: 1.3 },
      { clip: "light3", stamina: 1.1, dmgMul: 1.3, poise: 5, reach: 0.7, arc: 1.2 },
    ],
    heavy: { clip: "heavy", stamina: 1.05, dmgMul: 1.1, poise: 9, reach: 0.9, arc: 1.8, hyperFrom: 0.5 },
    special: "slam",
  },
  // Fights at range: narrow arc, quick jabs, a long finishing thrust; weak when crowded.
  spear: {
    light: [
      { clip: "light1", stamina: 1, dmgMul: 1, poise: 1, reach: 1.0, arc: 0.7 },
      { clip: "light2", stamina: 1, dmgMul: 1, poise: 1, reach: 1.0, arc: 0.7 },
      { clip: "light3", stamina: 1, dmgMul: 1.25, poise: 2, reach: 1.3, arc: 0.6 },
    ],
    heavy: { clip: "heavy", stamina: 1, dmgMul: 1.1, poise: 3, reach: 1.5, arc: 0.9 },
    special: "brace",
  },
};

/** The family whose moveset a weapon family uses (§13.3 temporary mapping). Anything unmapped (fists, pick, shield) keeps the old chain: undefined. */
export function movesetFamily(family: string): MovesetFamily | undefined {
  switch (family) {
    case "sword": case "dagger": return "sword";
    case "mace": case "axe": case "greatsword": return "mace";
    case "spear": return "spear";
    default: return undefined;
  }
}

export function movesetFor(family: string): Moveset | undefined {
  const f = movesetFamily(family);
  return f ? MOVESETS[f] : undefined;
}

/** Seconds each attack lasts, before the family's own speed. `gap` is how long the next light may wait and still chain. */
export const TEMPO: Record<MovesetFamily, { light: [number, number, number]; heavy: number; gap: number }> = {
  sword: { light: [0.38, 0.38, 0.5], heavy: 0.62, gap: 0.45 },
  mace: { light: [0.45, 0.45, 0.58], heavy: 0.75, gap: 0.45 },
  spear: { light: [0.36, 0.36, 0.52], heavy: 0.63, gap: 0.45 },
};

/** Greatswords and daggers borrow a family's attacks but keep their own speed (the old per-family scale). */
const SPEED_OF: Record<string, number> = { dagger: 0.82, axe: 1.12 / 1.1, greatsword: 1.28 / 1.1 };

/** How long an attack lasts for a weapon family, in seconds. */
export function attackDuration(family: string, slot: AttackSlot): number {
  const f = movesetFamily(family);
  if (!f) return 0;
  const t = TEMPO[f];
  const base = slot === "heavy" ? t.heavy : t.light[slot === "light1" ? 0 : slot === "light2" ? 1 : 2];
  return base * (SPEED_OF[family] ?? 1);
}

/** Stamina an attack costs: the weapon's own light or heavy cost with the family's multiplier, then `Game`'s fixed overhead and modifier. */
export function attackStamina(def: AttackDef, weaponCost: number, heavy: boolean, modifier = 0): number {
  return Math.round(((heavy ? weaponCost * 1.3 : weaponCost * 1.4) * def.stamina + 2) * (1 + modifier));
}

/** The attack def for a family and slot; undefined for a family with no MVP moveset. */
export function attackOf(family: string, slot: AttackSlot): AttackDef | undefined {
  const m = movesetFor(family);
  return m ? attackFor(m, slot) : undefined;
}

type Weapon = { family: string; damage: number; stamLight: number; stamHeavy: number };

/**
 * A bot against a dummy: a light chain looped forever, no misses. Damage and stamina per second,
 * the numbers CB-02's acceptance compares between families.
 */
export function sustainedLight(w: Weapon): { dps: number; stamPerSec: number } {
  const slots: AttackSlot[] = ["light1", "light2", "light3"];
  let dmg = 0, stam = 0, time = 0;
  for (const s of slots) {
    const def = attackOf(w.family, s);
    if (!def) throw new Error(`no moveset for ${w.family}`);
    dmg += w.damage * def.dmgMul;
    stam += attackStamina(def, w.stamLight, false);
    time += attackDuration(w.family, s);
  }
  time += TEMPO[movesetFamily(w.family)!].gap * 0.25 * slots.length; // a short reset between blows
  return { dps: dmg / time, stamPerSec: stam / time };
}

/** The same for heavies only. */
export function sustainedHeavy(w: Weapon): { dps: number; stamPerSec: number } {
  const def = attackOf(w.family, "heavy")!;
  const time = attackDuration(w.family, "heavy") + TEMPO[movesetFamily(w.family)!].gap * 0.25;
  return { dps: (w.damage * 1.6 * def.dmgMul) / time, stamPerSec: attackStamina(def, w.stamHeavy, true) / time };
}
