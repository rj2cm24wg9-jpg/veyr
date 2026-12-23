import type { ItemDef } from "../data/items.ts";
import { ARMOUR_STYLES, type ArmourLook, type ArmourStyle } from "../engine/rig.ts";

/**
 * What a character's armour looks like, from the pieces they wear, and the five-letter code
 * other players receive (head, chest, hands, legs, feet: l leather, i iron, s steel,
 * h houndhide, b Black Knight, - nothing). A chest of c is Village Wool: cloth, not armour, so it adds no plates; it
 * recolours the clothes the body already wears (cloth.ts). Clients that do not know the letter see no armour there.
 */
const ORDER = ["head", "chest", "hands", "legs", "feet"] as const;
const LETTERS = "lishb";
const WOOL = "c";
const STYLE_OF: Record<string, ArmourStyle> = {
  leather: "leather", iron: "iron", steel: "steel", gi: "bk", hunter: "leather",
  home_bronze: "iron", home_silver: "steel", home_gold: "steel",
  home_hardened: "leather", home_rivet: "iron", home_hound: "hound",
};

export function armourLook(worn: ItemDef[]): ArmourLook {
  const out: ArmourLook = {};
  for (const it of worn) {
    if (it.kind !== "armour") continue;
    // plain sets carry no set bonus, so their style is read from the id: arm_<style>_<slot>, arm_home_<style>_<slot>
    const style = it.set || STYLE_OF[it.id.split("_").slice(1, -1).join("_")];
    const slot = ORDER.find((s) => s === it.slot);
    if (slot && style && (ARMOUR_STYLES as string[]).includes(style)) out[slot] = style as ArmourStyle;
  }
  return out;
}

export function armourCode(a: ArmourLook): string {
  return ORDER.map((s) => {
    const st = a[s];
    return st ? LETTERS[ARMOUR_STYLES.indexOf(st)] : "-";
  }).join("");
}

/** The code for everything worn: the armour, and the wool when nothing covers it. */
export function wornGearCode(worn: ItemDef[]): string {
  const code = armourCode(armourLook(worn));
  return code[1] === "-" && worn.some((d) => d.id === "arm_cloth") ? code[0] + WOOL + code.slice(2) : code;
}

export const wearsWool = (code: string | undefined) => code?.[1] === WOOL;

export function armourFromCode(code: string | undefined): ArmourLook {
  const out: ArmourLook = {};
  if (!code) return out;
  ORDER.forEach((s, i) => {
    const k = LETTERS.indexOf(code[i] ?? "-");
    if (k >= 0) out[s] = ARMOUR_STYLES[k];
  });
  return out;
}
