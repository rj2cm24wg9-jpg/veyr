import type { TrinketLook } from "../engine/trinkets.ts";
import type { ItemDef } from "../data/items.ts";
import { ARMOUR_STYLES, type ArmourLook, type ArmourStyle } from "../engine/rig.ts";

/**
 * What a character's armour looks like, from the pieces they wear, and the five-letter code
 * other players receive (head, chest, hands, legs, feet: l leather, i iron, s steel,
 * h houndhide, b Black Knight, g grave iron, r bronze, v silver, a gold; on the head only, o is the Jewelled Circlet; on the chest only, d is the Hardened Hide Vest, - nothing).
 */
const ORDER = ["head", "chest", "hands", "legs", "feet"] as const;
const LETTERS = "lishbgrva";
const STYLE_OF: Record<string, ArmourStyle> = {
  leather: "leather", iron: "iron", steel: "steel", gi: "grave", hunter: "leather",
  home_bronze: "bronze", home_silver: "silver", home_gold: "gold",
  home_hardened: "leather", home_rivet: "iron", home_hound: "hound",
};

const TRINKET_OF: Record<string, TrinketLook> = {
  trk_home_amethyst_ring: "ring", trk_home_sapphire_amulet: "sapphire", trk_home_ruby_amulet: "ruby", trk_hound_bell: "bell",
};
// sent to other players as a sixth letter after the five armour slots; a client that only reads five ignores it
const TRINKET_LETTER: Record<TrinketLook, string> = { ring: "a", sapphire: "s", ruby: "r", bell: "b" };

export function armourLook(worn: ItemDef[]): ArmourLook {
  const out: ArmourLook = {};
  for (const it of worn) {
    // the trinket slot holds jewellery (made as armour) and the hound bell (its own kind), so it is read first
    if (it.slot === "trinket" && TRINKET_OF[it.id]) { out.trinket = TRINKET_OF[it.id]; continue; }
    if (it.kind !== "armour") continue;
    // plain sets carry no set bonus, so their style is read from the id: arm_<style>_<slot>, arm_home_<style>_<slot>
    const style = it.set || STYLE_OF[it.id.split("_").slice(1, -1).join("_")];
    const slot = ORDER.find((s) => s === it.slot);
    if (it.id === "arm_home_gold_circlet") { out.head = "circlet"; continue; }
    if (it.id === "arm_home_hardened_vest") { out.chest = "hardened"; continue; }
    if (it.id === "arm_hunter_hands") { out.hands = "studded"; continue; }
    if (it.id === "arm_home_hound_boots") { out.feet = "trail"; continue; }
    if (slot && style && (ARMOUR_STYLES as string[]).includes(style)) out[slot] = style as ArmourStyle;
  }
  return out;
}

export function armourCode(a: ArmourLook): string {
  return ORDER.map((s) => {
    const st = a[s];
    return st === "circlet" ? "o" : st === "hardened" ? "d" : st === "studded" ? "u" : st === "trail" ? "t" : st ? LETTERS[ARMOUR_STYLES.indexOf(st)] : "-";
  }).join("") + (a.trinket ? TRINKET_LETTER[a.trinket] : "");
}

export function armourFromCode(code: string | undefined): ArmourLook {
  const out: ArmourLook = {};
  if (!code) return out;
  ORDER.forEach((s, i) => {
    if (s === "head" && code[i] === "o") { out.head = "circlet"; return; }
    if (s === "chest" && code[i] === "d") { out.chest = "hardened"; return; }
    if (s === "hands" && code[i] === "u") { out.hands = "studded"; return; }
    if (s === "feet" && code[i] === "t") { out.feet = "trail"; return; }
    const k = LETTERS.indexOf(code[i] ?? "-");
    if (k >= 0) out[s] = ARMOUR_STYLES[k];
  });
  const worn = (Object.keys(TRINKET_LETTER) as TrinketLook[]).find((t) => TRINKET_LETTER[t] === code[ORDER.length]);
  if (worn) out.trinket = worn;
  return out;
}
