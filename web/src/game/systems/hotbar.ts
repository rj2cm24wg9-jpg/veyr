import { PLAY_ITEMS as ITEMS, type ItemDef } from "../data/items.ts";

export const HOTBAR_SIZE = 10;

/** A carried stack, in the shape Game.ts keeps inventory in. */
export type HotbarStack = { uid: string; def: string; count: number; equipped: boolean; mod?: string | null };

/** Assigned item def ids, one per slot; "" is an empty slot. */
export type HotbarAssignment = string[];

const isTool = (d: ItemDef) =>
  d.family === "pick" || d.family === "axe" || d.moveset.includes("pick") || d.moveset.includes("axe");

/** Defs the hotbar may hold: weapons (tools included) and consumables. Armour, materials, coins and keys stay in the bag. */
export const hotbarUsable = (d: ItemDef | undefined): d is ItemDef =>
  !!d && (d.kind === "weapon" || d.kind === "consumable");

const isPick = (d: ItemDef) => d.family === "pick" || d.moveset.includes("pick");

// Weapons, picks, axes, heals, the rest. What is in the hand plays no part: a swap must not move the slots.
function category(d: ItemDef): number {
  if (d.kind === "weapon") return isPick(d) ? 2 : isTool(d) ? 3 : 1;
  return d.heal > 0 ? 4 : 5;
}

function compare(a: ItemDef, b: ItemDef): number {
  const ca = category(a);
  const cb = category(b);
  if (ca !== cb) return ca - cb;
  // lowest tier first, so a better find joins after what you already reach for
  if (ca <= 3) return a.tier - b.tier || a.name.localeCompare(b.name);
  if (ca === 4) return a.heal - b.heal || a.name.localeCompare(b.name);
  return a.name.localeCompare(b.name);
}

/**
 * Deterministic default assignment from the carried stacks: weapons, picks, axes,
 * healing consumables (weakest first), other consumables, each by tier rising. The
 * same items give the same slots whatever is equipped, so swaps and reloads keep
 * them where they were. No duplicates, never more than HOTBAR_SIZE, "" pads the rest.
 */
export function deriveHotbar(stacks: readonly HotbarStack[]): HotbarAssignment {
  const seen = new Map<string, ItemDef>();
  for (const s of stacks) {
    if (s.count <= 0) continue;
    const d = ITEMS[s.def];
    if (hotbarUsable(d)) seen.set(s.def, d);
  }
  const out = [...seen.values()].sort(compare).map((d) => d.id).slice(0, HOTBAR_SIZE);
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

/** Best non-tool weapon on the bar (first in slot order on a tie), falling back to the first tool. */
export function stowedWeaponId(hotbar: readonly string[], heldId: string): string | null {
  let tool: string | null = null;
  let best: ItemDef | null = null;
  for (const id of hotbar) {
    const d = ITEMS[id];
    if (!d || d.kind !== "weapon" || d.slot !== "main" || id === heldId || id === "wpn_fists" || d.moveset === "shield") continue;
    if (isTool(d)) tool ??= id;
    else if (!best || d.tier > best.tier) best = d;
  }
  return best?.id ?? tool;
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
  for (let i = 0; i < HOTBAR_SIZE; i++) {
    const v = value[i];
    if (typeof v === "string" && v && hotbarUsable(ITEMS[v]) && !seen.has(v)) {
      seen.add(v);
      out.push(v);
    } else {
      out.push("");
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
