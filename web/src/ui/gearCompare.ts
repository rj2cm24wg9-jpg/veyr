import { ITEMS, type ItemDef } from "../game/data/items.ts";
import { ORES } from "../game/data/mining.ts";

/** What the player holds, as the HUD reports it: the item id and whether it is worn or in hand. */
export type Held = { id: string; equipped: boolean };
export type Comparison = { text: string; tone: "up" | "down" | "same" };

const isPick = (d: ItemDef) => d.moveset.includes("pick");

function against(value: number, from: number, stat: string, name: string | null): Comparison {
  const gain = value - from;
  const over = name ? ` your ${name}` : " an empty slot";
  if (gain > 0) return { tone: "up", text: `+${gain} ${stat} over${over}` };
  if (gain < 0) return { tone: "down", text: `${gain} ${stat} against${over}` };
  return { tone: "same", text: `Same ${stat} as${over}` };
}

/** A pick is judged by the rock it opens, against the best pick carried. */
function pickAgainst(d: ItemDef, held: Held[]): Comparison {
  const best = held
    .map((h) => ITEMS[h.id])
    .filter((o): o is ItemDef => !!o && isPick(o))
    .sort((a, b) => b.tier - a.tier)[0];
  const from = best?.tier ?? 0;
  if (d.tier > from) {
    const opened = [...new Set(Object.values(ORES).filter((o) => o.tier > from && o.tier <= d.tier).map((o) => ITEMS[o.item].name))];
    if (opened.length) return { tone: "up", text: `Lets you mine ${opened.join(", ")}` };
  }
  if (!best) return { tone: "up", text: "Your first pick" };
  if (d.tier < best.tier) return { tone: "down", text: `Opens less rock than your ${best.name}` };
  return { tone: "same", text: `Opens the same rock as your ${best.name}` };
}

/**
 * How one piece of gear stands against what the player has now. Null for anything that is not
 * equipped gear, and for the very piece already worn.
 */
export function gearCompare(id: string, held: Held[]): Comparison | null {
  const d = ITEMS[id];
  if (!d || d.slot === "none" || (d.kind !== "armour" && d.kind !== "weapon")) return null;
  if (isPick(d)) return pickAgainst(d, held);
  const worn = held.map((h) => (h.equipped ? ITEMS[h.id] : undefined)).find((o) => o && o.slot === d.slot);
  if (worn?.id === d.id) return null;
  if (d.kind === "weapon") return against(d.damage, worn?.damage ?? ITEMS.wpn_fists.damage, "damage", worn?.name ?? ITEMS.wpn_fists.name);
  // a shield's number is used when blocking; it is not part of the Defence total
  return against(d.defence, worn?.defence ?? 0, d.slot === "off" ? "shield defence" : "defence", worn?.name ?? null);
}
