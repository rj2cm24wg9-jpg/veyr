import { ITEMS, RECIPES, type ItemDef, type RecipeDef } from "./content.ts";
import type { Station } from "./data/zones.ts";
import { EDGE_ITEMS } from "./data/quests.ts";

export type Stack = { uid: string; def: string; count: number; equipped: boolean; /** a modifier (data/items.ts MODIFIERS) */ mod?: string | null };

export function item(id: string): ItemDef {
  const d = ITEMS[id];
  if (!d) throw new Error("unknown item " + id);
  return d;
}

/** Does the bag hold an edge (any weapon The Bell Rang accepts)? Tanic, the castle door and the objective line ask this. */
export function holdsEdge(items: readonly Stack[]): boolean {
  return EDGE_ITEMS.some((id) => countOf(items, id) > 0);
}

export function countOf(items: readonly Stack[], def: string): number {
  let n = 0;
  for (const s of items) if (s.def === def) n += s.count;
  return n;
}

export function chopSeconds(items: readonly Stack[]): number {
  const tier = items.reduce((best, s) => {
    const d = ITEMS[s.def];
    return d?.family === "axe" ? Math.max(best, d.tier) : best;
  }, 0);
  return tier >= 7 ? 0.68 : tier >= 4 ? 0.9 : 1.2;
}

export const LOAD_LIMIT = 40;

export function packLoad(items: readonly Stack[]): number {
  return items.reduce((load, s) => load + (ITEMS[s.def]?.kind === "mat" ? s.count : 0), 0);
}

export function gatherFits(items: readonly Stack[], def: string, starter: boolean): boolean {
  if (starter && ((def === "mat_flint" && countOf(items, def) < 2) || (def === "mat_wood" && countOf(items, def) < 1))) return true;
  return ITEMS[def]?.kind !== "mat" || packLoad(items) < LOAD_LIMIT;
}

/** The most healing items (bandages, draughts, tonics, food: anything used for health) carried at once, all kinds together. */
export const HEAL_CAP = 4;
export const HEAL_FULL = `You can carry only ${HEAL_CAP} healing items`;

export function isHeal(def: string): boolean {
  const d = item(def);
  return d.kind === "consumable" && d.heal > 0;
}

export function healCount(items: readonly Stack[]): number {
  return items.reduce((n, s) => n + (isHeal(s.def) ? s.count : 0), 0);
}

/** Backpack capacity in stacks (server/schema.sql vm_bag_slots agrees). */
export const BAG_SLOTS = 20;

/** Worn gear sits on the body, crowns in the purse and key items on a cord: none of them fills a backpack slot. */
export function takesSlot(def: string): boolean {
  const d = ITEMS[def];
  return !!d && d.kind !== "coin" && d.kind !== "key";
}

/** Backpack slots in use: one per unequipped stack that takes a slot. */
export function bagSlotsUsed(items: readonly Stack[]): number {
  let n = 0;
  for (const s of items) if (!s.equipped && takesSlot(s.def)) n++;
  return n;
}

/** How many of this item the backpack can still take without a new slot plus with the free slots left. */
function slotRoom(items: readonly Stack[], def: string): number {
  if (!takesSlot(def)) return Infinity;
  const d = item(def);
  const size = Math.max(1, d.stack);
  let topUp = 0;
  if (size > 1) for (const s of items) if (s.def === def && !s.equipped && !s.mod && s.count < size) topUp += size - s.count;
  return topUp + Math.max(0, BAG_SLOTS - bagSlotsUsed(items)) * size;
}

/**
 * How many more of this item fit: the backpack's 20 slots, and healing items four in all.
 * A bag already over either limit (a save from before it) keeps what it has and takes nothing new.
 */
export function roomFor(items: readonly Stack[], def: string): number {
  const heal = isHeal(def) ? Math.max(0, HEAL_CAP - healCount(items)) : Infinity;
  return Math.min(heal, slotRoom(items, def));
}

export const BAG_FULL = `Your backpack is full (${BAG_SLOTS}/${BAG_SLOTS} slots)`;

/** Why roomFor said no: the healing limit or the backpack's slots. */
export function roomMessage(items: readonly Stack[], def: string): string {
  if (isHeal(def) && HEAL_CAP - healCount(items) <= slotRoom(items, def)) return HEAL_FULL;
  return `Your backpack is full (${Math.min(bagSlotsUsed(items), BAG_SLOTS)}/${BAG_SLOTS} slots)`;
}

/** Adds up to n: healing items stop at HEAL_CAP in all (server/schema.sql vm_add_item agrees). */
export function addItem(items: Stack[], def: string, n: number, uid: () => string): Stack[] {
  const d = item(def);
  n = Math.min(n, roomFor(items, def));
  if (n <= 0) return items.map((s) => ({ ...s }));
  const next = items.map((s) => ({ ...s }));
  if (d.stack > 1) {
    // top up every part-filled stack first, so a full backpack fills its stacks before it needs a slot
    for (const stack of next) {
      if (stack.def !== def || stack.equipped || stack.mod || stack.count >= d.stack) continue;
      const take = Math.min(d.stack - stack.count, n);
      stack.count += take;
      n -= take;
      if (n <= 0) return next;
    }
  }
  if (d.soulbound && next.some((s) => s.def === def)) return next;
  while (n > 0) {
    const take = Math.min(n, Math.max(1, d.stack));
    next.push({ uid: uid(), def, count: take, equipped: false });
    n -= take;
  }
  return next;
}

/** Mints "i<n>" uids past the highest the bag holds: the realm mints the same form, so a repeat would make equip() pick the wrong stack. */
export function uidMinter(bag: () => readonly Stack[]): () => string {
  let next = 1;
  return () => {
    for (const s of bag()) {
      const m = /^i(\d+)$/.exec(s.uid);
      if (m) next = Math.max(next, Number(m[1]) + 1);
    }
    return "i" + next++;
  };
}

export function consume(items: Stack[], def: string, n: number): Stack[] | null {
  if (countOf(items, def) < n) return null;
  const next = items.map((s) => ({ ...s }));
  let left = n;
  for (const s of next) {
    if (s.def !== def || left <= 0) continue;
    const take = Math.min(s.count, left);
    s.count -= take;
    left -= take;
  }
  return next.filter((s) => s.count > 0);
}

export function tryCraft(
  items: Stack[],
  recipeId: string,
  station: Station,
  uid: () => string,
  level = Infinity,
): { items: Stack[]; ok: boolean; reason: string; made?: string } {
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return { items, ok: false, reason: "recipe" };
  if (level < recipeLevel(recipe)) return { items, ok: false, reason: "level" };
  if (recipe.station !== "hand" && station !== recipe.station) return { items, ok: false, reason: "station" };
  let next = items.map((s) => ({ ...s }));
  for (const input of recipe.inputs) {
    const consumed = consume(next, input.id, input.n);
    if (!consumed) return { items, ok: false, reason: "materials" };
    next = consumed;
  }
  // counted once the inputs are gone: a draught brewed from a draught takes no new room
  if (roomFor(next, recipe.out) < 1) return { items, ok: false, reason: "full" };
  const had = countOf(next, recipe.out);
  next = addItem(next, recipe.out, 1, uid);
  if (countOf(next, recipe.out) === had && item(recipe.out).soulbound) {
    return { items: next, ok: true, reason: "owned", made: recipe.out };
  }
  return { items: next, ok: true, reason: "", made: recipe.out };
}

export function equipped(items: readonly Stack[], slot: "main" | "off"): Stack | undefined {
  return items.find((s) => s.equipped && item(s.def).slot === slot);
}

export function equip(items: Stack[], uid: string): Stack[] {
  const target = items.find((s) => s.uid === uid);
  if (!target) return items;
  const d = item(target.def);
  if (d.slot === "none" && d.kind !== "consumable") return items;
  return items.map((s) => {
    if (s.uid === uid) return { ...s, equipped: d.kind !== "consumable" };
    if (d.slot !== "none" && item(s.def).slot === d.slot) return { ...s, equipped: false };
    return { ...s };
  });
}

/** Faithful slice formula: skill, heavy, weakness, block, then diminishing defence. Minimum 1 if it connects. */
export function strikeDamage(opts: {
  weapon: ItemDef;
  heavy: boolean;
  skillRank: number;
  weakness: boolean;
  blocking: boolean;
  shield: boolean;
  defence: number;
  defenceK?: number;
}): number {
  let raw = opts.weapon.damage * (opts.heavy ? 1.6 : 1);
  raw *= 1 + 0.05 * opts.skillRank;
  if (opts.weakness) raw *= 1.25;
  if (opts.blocking && opts.shield) raw *= 0.35;
  else if (opts.blocking) raw = raw;
  const k = opts.defenceK ?? 40;
  if (!opts.blocking && opts.defence > 0) {
    raw *= 1 - opts.defence / (opts.defence + k);
  }
  return Math.max(1, Math.round(raw));
}

export function grantUniques(items: Stack[], ids: string[], uid: () => string): { items: Stack[]; minted: string[] } {
  let next = items;
  const minted: string[] = [];
  for (const id of ids) {
    if (countOf(next, id) > 0) continue;
    next = addItem(next, id, 1, uid);
    minted.push(id);
  }
  return { items: next, minted };
}

export function gateOpen(seals: readonly string[]): boolean {
  return seals.includes("seal_cookie");
}

export function canMine(nodeTier: number, needSeal: string | null, toolTier: number, seals: readonly string[]): string {
  if (needSeal && !seals.includes(needSeal)) return "sealed";
  if (toolTier < nodeTier) return "tier";
  return "";
}

export function recipeLevel(recipe: Pick<RecipeDef, "level">): number {
  return recipe.level ?? 1;
}

/** What the craft list shows at this level: every recipe unlocked by it, in book order, and the next `peek` still locked (lowest level first). */
export function craftList<R extends Pick<RecipeDef, "level">>(recipes: readonly R[], level: number, peek = 2): { open: R[]; next: R[] } {
  const open = recipes.filter((r) => recipeLevel(r) <= level);
  const next = recipes
    .filter((r) => recipeLevel(r) > level)
    .map((r, i) => [r, i] as const)
    .sort((a, b) => recipeLevel(a[0]) - recipeLevel(b[0]) || a[1] - b[1])
    .slice(0, peek)
    .map(([r]) => r);
  return { open, next };
}

export function recipeHint(recipe: RecipeDef, items: readonly Stack[]): string {
  return recipe.inputs
    .map((i) => `${item(i.id).name} ${countOf(items, i.id)}/${i.n}`)
    .join(" · ");
}
