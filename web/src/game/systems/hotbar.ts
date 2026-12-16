import { ITEMS, type ItemDef } from "../data/items.ts";

export const HOTBAR_SIZE = 8;

/** A carried stack, in the shape Game.ts keeps inventory in. */
export type HotbarStack = { uid: string; def: string; count: number; equipped: boolean; mod?: string | null };

/** Assigned item def ids, one per slot; "" is an empty slot. */
export type HotbarAssignment = string[];

const isTool = (d: ItemDef) =>
  d.family === "pick" || d.family === "axe" || d.moveset.includes("pick") || d.moveset.includes("axe");

/** Defs the hotbar may hold: weapons (tools included) and consumables. Armour, materials, coins and keys stay in the bag. */
export const hotbarUsable = (d: ItemDef | undefined): d is ItemDef =>
  !!d && (d.kind === "weapon" || d.kind === "consumable");

function category(d: ItemDef, equipped: boolean): number {
  if (equipped && d.slot === "main") return 0;
  if (d.kind === "weapon") return isTool(d) ? 2 : 1;
  return d.heal > 0 ? 3 : 4;
}

function compare(a: { def: ItemDef; equipped: boolean }, b: { def: ItemDef; equipped: boolean }): number {
  const ca = category(a.def, a.equipped);
  const cb = category(b.def, b.equipped);
  if (ca !== cb) return ca - cb;
  if (ca <= 2) return b.def.tier - a.def.tier || a.def.name.localeCompare(b.def.name);
  if (ca === 3) return a.def.heal - b.def.heal || a.def.name.localeCompare(b.def.name);
  return a.def.name.localeCompare(b.def.name);
}

/**
 * Deterministic default assignment from the carried stacks: equipped main-hand
 * weapon first, then weapons by tier, tools, healing consumables (weakest first),
 * other consumables. No duplicates, never more than HOTBAR_SIZE, "" pads the rest.
 */
export function deriveHotbar(stacks: readonly HotbarStack[]): HotbarAssignment {
  const seen = new Map<string, { def: ItemDef; equipped: boolean }>();
  for (const s of stacks) {
    if (s.count <= 0) continue;
    const d = ITEMS[s.def];
    if (!hotbarUsable(d)) continue;
    const prev = seen.get(s.def);
    if (!prev || (s.equipped && !prev.equipped)) seen.set(s.def, { def: d, equipped: s.equipped });
  }
  const ordered = [...seen.values()].sort(compare).map((v) => v.def.id);
  const out = ordered.slice(0, HOTBAR_SIZE);
  while (out.length < HOTBAR_SIZE) out.push("");
  return out;
}

/** The stack a hotbar slot resolves to: an equipped stack first, else the biggest stack. */
export function resolveHotbarSlot(stacks: readonly HotbarStack[], defId: string): string | null {
  let best: HotbarStack | null = null;
  for (const s of stacks) {
    if (s.def !== defId || s.count <= 0) continue;
    if (!best || (s.equipped && !best.equipped) || (!s.equipped && !best.equipped && s.count > best.count)) best = s;
  }
  return best?.uid ?? null;
}

/** First non-tool weapon in slot order, falling back to the first tool. */
export function stowedWeaponId(hotbar: readonly string[], heldId: string): string | null {
  let tool: string | null = null;
  for (const id of hotbar) {
    const d = ITEMS[id];
    if (!d || d.kind !== "weapon" || d.slot !== "main" || id === heldId || id === "wpn_fists" || d.moveset === "shield") continue;
    if (!isTool(d)) return id;
    tool ??= id;
  }
  return tool;
}

/**
 * Keep assignments the player still owns, drop the rest, and fill empty slots
 * from the deterministic derivation. The inventory stays the source of truth:
 * this never invents an item and never keeps one the player no longer carries.
 */
export function reconcileHotbar(assignment: readonly string[], stacks: readonly HotbarStack[]): HotbarAssignment {
  const owned = new Set(stacks.filter((s) => s.count > 0).map((s) => s.def));
  const kept = assignment.slice(0, HOTBAR_SIZE).map((id) => (id && owned.has(id) ? id : ""));
  const derived = deriveHotbar(stacks);
  const used = new Set(kept.filter(Boolean));
  let fill = 0;
  const out = kept.map((id) => {
    if (id) return id;
    while (fill < derived.length && (used.has(derived[fill]) || !derived[fill])) fill++;
    const next = derived[fill] ?? "";
    if (next) used.add(next);
    fill++;
    return next;
  });
  while (out.length < HOTBAR_SIZE) out.push("");
  return out;
}
