import { ITEMS, type ItemDef } from "../data/items.ts";

/** Seven slots, keys 1-7. Each slot is a shortcut to a stack in the backpack, never a second store of items. */
export const HOTBAR_SIZE = 7;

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
 * Keep a saved assignment the player still owns, drop the rest, and fill only
 * the slots a dropped item vacated from the deterministic derivation. A slot
 * that was already empty — e.g. one the player cleared on purpose — stays
 * empty: a saved choice (including an empty slot) is never overridden. The
 * inventory stays the source of truth: this never invents an item and never
 * keeps one the player no longer carries.
 */
export function reconcileHotbar(assignment: readonly string[], stacks: readonly HotbarStack[]): HotbarAssignment {
  const owned = new Set(stacks.filter((s) => s.count > 0).map((s) => s.def));
  const kept: string[] = [];
  const vacated: boolean[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < HOTBAR_SIZE; i++) {
    const id = assignment[i] ?? "";
    if (id && owned.has(id) && hotbarUsable(ITEMS[id]) && !seen.has(id)) {
      seen.add(id);
      kept.push(id);
      vacated.push(false);
    } else {
      // A slot that held something is vacated (refill it below); a slot that
      // was already empty stays empty.
      vacated.push(id !== "");
      kept.push("");
    }
  }
  const derived = deriveHotbar(stacks);
  const used = new Set(kept.filter(Boolean));
  let fill = 0;
  const out = kept.map((id, i) => {
    if (id || !vacated[i]) return id;
    while (fill < derived.length && (used.has(derived[fill]) || !derived[fill])) fill++;
    const next = derived[fill] ?? "";
    if (next) used.add(next);
    fill++;
    return next;
  });
  while (out.length < HOTBAR_SIZE) out.push("");
  return out;
}

/**
 * A saved assignment, as stored: an array of up to HOTBAR_SIZE item def ids,
 * "" for an empty slot. Sanitises rather than rejecting: unknown or
 * unusable defs and duplicates after the first become "". Returns null for
 * anything that is not an array at all (no save: fall back to the
 * deterministic derivation).
 */
export function readHotbarAssignment(value: unknown): HotbarAssignment | null {
  if (!Array.isArray(value)) return null;
  const seen = new Set<string>();
  const out: string[] = [];
  const keep = (v: unknown) => typeof v === "string" && !!v && hotbarUsable(ITEMS[v]) && !seen.has(v);
  for (let i = 0; i < HOTBAR_SIZE; i++) {
    const v = value[i];
    if (keep(v)) {
      seen.add(v as string);
      out.push(v as string);
    } else {
      out.push("");
    }
  }
  // a bar saved when there were ten slots: what sat past the seventh moves into the empty slots, in order
  for (let i = HOTBAR_SIZE; i < value.length; i++) {
    const v = value[i];
    const gap = out.indexOf("");
    if (gap < 0) break;
    if (keep(v)) {
      seen.add(v as string);
      out[gap] = v as string;
    }
  }
  return out;
}

/** Serialise a saved assignment for storage (localStorage per character). */
export function encodeHotbarAssignment(assignment: readonly string[]): string {
  return JSON.stringify(assignment.slice(0, HOTBAR_SIZE));
}

/** Parse a stored assignment; null when there is no save or it is unreadable. */
export function decodeHotbarAssignment(raw: string | null): HotbarAssignment | null {
  if (typeof raw !== "string" || !raw) return null;
  try {
    return readHotbarAssignment(JSON.parse(raw));
  } catch {
    return null;
  }
}

/**
 * Assign an eligible item to a slot. The item moves if it already sits in
 * another slot, and replaces whatever the target slot held. Returns the same
 * array reference when nothing changes (unknown/unowned/unusable item, or a
 * slot out of range), so callers can tell a no-op from a change.
 */
export function assignHotbarSlot(assignment: readonly string[], slot: number, defId: string, stacks: readonly HotbarStack[]): HotbarAssignment {
  if (!Number.isInteger(slot) || slot < 0 || slot >= HOTBAR_SIZE) return assignment as HotbarAssignment;
  if (!hotbarUsable(ITEMS[defId])) return assignment as HotbarAssignment;
  if (!stacks.some((s) => s.def === defId && s.count > 0)) return assignment as HotbarAssignment;
  if (assignment[slot] === defId) return assignment as HotbarAssignment;
  const next = assignment.slice(0, HOTBAR_SIZE);
  while (next.length < HOTBAR_SIZE) next.push("");
  for (let i = 0; i < HOTBAR_SIZE; i++) if (next[i] === defId) next[i] = "";
  next[slot] = defId;
  return next;
}

/** Clear a slot. Returns the same array reference when nothing changes. */
export function clearHotbarSlot(assignment: readonly string[], slot: number): HotbarAssignment {
  if (!Number.isInteger(slot) || slot < 0 || slot >= HOTBAR_SIZE) return assignment as HotbarAssignment;
  if (!assignment[slot]) return assignment as HotbarAssignment;
  const next = assignment.slice(0, HOTBAR_SIZE);
  while (next.length < HOTBAR_SIZE) next.push("");
  next[slot] = "";
  return next;
}
