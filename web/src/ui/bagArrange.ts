/**
 * How the backpack is laid out: the sort order, the pinned favourites, and the words that go with them.
 * Layout is a choice about the screen, not the save: it lives in this device's localStorage and never
 * touches the inventory, so nothing here can lose, move or duplicate an item.
 */
import { BAG_CATS, bagCategory, type BagCat } from "./bagCategory.ts";
import { countLabel } from "./countLabel.ts";

export type BagSort = "found" | "type" | "name";
export const BAG_SORTS: readonly [BagSort, string, string][] = [
  ["found", "Found", "Sort by the order you found things"],
  ["type", "Type", "Sort by type"],
  ["name", "Name", "Sort by name"],
];

/** `pins` are item ids, first pinned first. An id, not one stack: bandages stay pinned after the last is used. */
export type BagPrefs = { sort: BagSort; pins: string[] };
export const NO_PREFS: BagPrefs = { sort: "found", pins: [] };
const MAX_PINS = 60;

export const bagPrefsKey = (owner: string) => "veyrmarch.bag." + owner;

/** Read saved preferences. Anything missing or damaged falls back to its default; it never throws. */
export function decodeBagPrefs(raw: string | null): BagPrefs {
  let v: unknown;
  try { v = JSON.parse(raw ?? "null"); } catch { return NO_PREFS; }
  if (!v || typeof v !== "object") return NO_PREFS;
  const { sort, pins } = v as { sort?: unknown; pins?: unknown };
  return {
    sort: BAG_SORTS.find(([s]) => s === sort)?.[0] ?? "found",
    pins: Array.isArray(pins) ? [...new Set(pins.filter((p): p is string => typeof p === "string" && p !== ""))].slice(0, MAX_PINS) : [],
  };
}

export function togglePin(prefs: BagPrefs, id: string): BagPrefs {
  const pins = prefs.pins.includes(id) ? prefs.pins.filter((p) => p !== id) : [...prefs.pins, id].slice(-MAX_PINS);
  return { ...prefs, pins };
}

type Item = { id: string; name: string; kind: string };
const CAT_ORDER = new Map(BAG_CATS.map(([c], k) => [c, k]));

/** Pinned items first, in the order they were pinned, whatever the sort; then the rest, sorted. */
export function arrangeBag<T extends Item>(items: readonly T[], { sort, pins }: BagPrefs): T[] {
  const place = new Map(pins.map((id, k) => [id, k]));
  const cat = (i: T) => CAT_ORDER.get(bagCategory(i.kind, i.id)) ?? 0;
  const byName = (a: T, b: T) => a.name.localeCompare(b.name, "en");
  // Array.prototype.sort is stable, so equal items keep the order they were found in
  return [...items].sort((a, b) => {
    const pa = place.get(a.id) ?? Infinity, pb = place.get(b.id) ?? Infinity;
    if (pa !== pb) return pa - pb;
    if (pa !== Infinity || sort === "found") return 0;
    return sort === "type" ? cat(a) - cat(b) || byName(a, b) : byName(a, b);
  });
}

/** "19 items", "6 of 19 items", with " · 2 pinned" when some of those shown are pinned. */
export function bagCountText(shown: number, total: number, pinned: number): string {
  return (shown === total ? countLabel(total, "item") : `${shown} of ${countLabel(total, "item")}`) + (pinned ? ` · ${pinned} pinned` : "");
}

const EMPTY: Record<BagCat, string> = {
  all: "Your backpack is empty. Gather flint and wood in the forest.",
  weapons: "No weapons or tools here. Craft one, or buy one from a smith.",
  armour: "No spare armour here. What you wear is under Equipment.",
  consumables: "No food or bandages here. Craft a bandage from fibre.",
  materials: "No worked materials here. Smelt ore, or hunt for hide and bone.",
  resources: "No raw resources here. Gather wood, stone and flint.",
  quest: "No quest items here.",
  misc: "No trinkets or trophies here.",
};
export const bagEmptyText = (cat: BagCat, total: number) => EMPTY[total === 0 ? "all" : cat];
