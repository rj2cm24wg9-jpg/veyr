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

export type StatRow = { label: string; yours: number | null; theirs: number; tone: Comparison["tone"] };
export type ShopView = {
  /** what is being compared against; null for an empty slot */
  versus: string | null;
  rows: StatRow[];
  /** the one-line verdict, the same words the bag uses */
  verdict: Comparison | null;
  /** "wearing": this very piece is on; "equip": bought and waiting in the bag; "buy": not owned */
  state: "wearing" | "equip" | "buy";
  /** the stack to put on when state is "equip" */
  uid: string | null;
};

/** `lower` marks a cost, where a smaller number is the better one. */
function row(label: string, yours: number | null, theirs: number, lower = false): StatRow {
  const gain = (theirs - (yours ?? 0)) * (lower ? -1 : 1);
  return { label, yours, theirs, tone: gain > 0 ? "up" : gain < 0 ? "down" : "same" };
}

/** A shop row's side-by-side: each stat of the piece on sale beside the one it would replace. */
export function shopView(id: string, held: (Held & { uid: string })[]): ShopView | null {
  const d = ITEMS[id];
  if (!d || d.slot === "none" || (d.kind !== "armour" && d.kind !== "weapon")) return null;
  const owned = held.filter((h) => h.id === id);
  if (owned.some((h) => h.equipped)) return { versus: null, rows: [], verdict: null, state: "wearing", uid: null };
  // a copy already bought is not something to measure the piece against
  const others = held.filter((h) => h.id !== id);
  const worn = others.map((h) => (h.equipped ? ITEMS[h.id] : undefined)).find((o) => o && o.slot === d.slot);
  const carriedPick = others.map((h) => ITEMS[h.id]).filter((o): o is ItemDef => !!o && isPick(o)).sort((a, b) => b.tier - a.tier)[0];
  const was = isPick(d) ? carriedPick : worn ?? (d.slot === "main" ? ITEMS.wpn_fists : undefined);

  const rows: StatRow[] = [row("Tier", was ? was.tier : null, d.tier)];
  if (d.kind === "weapon") {
    rows.push(row("Damage", was ? was.damage : null, d.damage));
    // reach and stamina only when the two differ, and only against a real weapon
    if (was && was.id !== "wpn_fists") {
      if (was.range !== d.range) rows.push(row("Reach", was.range, d.range));
      if (was.stamLight !== d.stamLight) rows.push(row("Stamina a swing", was.stamLight, d.stamLight, true));
    }
  } else rows.push(row(d.slot === "off" ? "Shield defence" : "Defence", was ? was.defence : null, d.defence));

  return { versus: was?.name ?? null, rows, verdict: gearCompare(id, others), state: owned.length ? "equip" : "buy", uid: owned[0]?.uid ?? null };
}
