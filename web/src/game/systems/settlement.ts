import { foodOf } from "./hunger.ts";
import type { Homestead } from "./homestead.ts";

/**
 * SETL-01: the settlement ledger (design bible §17.1, programme Phase 19). A homestead is a camp once it has a
 * bedroll and a fire, and a village once it has four beds, a well, a workbench, a palisade and food in store.
 * Town and city are later tiers; nothing here spawns NPCs yet (a farmer arriving is the next slice, and he
 * does not come while the store has no food).
 */
export type Need = { label: string; have: number; need: number };
export type TierDef = { tier: number; name: string; needs: (count: Counts) => Need[] };
type Counts = { piece: (kind: string) => number; food: number };

/** Palisade sections that count as "a palisade": enough to close one side of a 4 × 4 m yard and turn the corner. */
export const VILLAGE_PALISADE = 4;
/** Food (portions, any edible item) kept in the homestead's chests and barrels. */
export const VILLAGE_FOOD = 10;

export const TIERS: readonly TierDef[] = [
  { tier: 0, name: "Camp", needs: (c) => [
    { label: "Bedroll", have: c.piece("bed"), need: 1 },
    { label: "Campfire", have: c.piece("campfire"), need: 1 },
  ] },
  { tier: 1, name: "Village", needs: (c) => [
    { label: "Beds", have: c.piece("bed"), need: 4 },
    { label: "Well", have: c.piece("well"), need: 1 },
    { label: "Workbench", have: c.piece("bench"), need: 1 },
    { label: "Palisade", have: c.piece("palisade"), need: VILLAGE_PALISADE },
    { label: "Food in store", have: c.food, need: VILLAGE_FOOD },
  ] },
];

export type Ledger = {
  /** -1 until the first camp stands */
  tier: number;
  name: string;
  /** the next tier and what it still needs, or null at the top tier this build knows */
  next: { name: string; needs: Need[] } | null;
};

export function storedFood(plot: Homestead): number {
  let n = 0;
  for (const stock of Object.values(plot.chests)) for (const s of stock) if (foodOf(s.id) && Number.isFinite(s.n) && s.n > 0) n += s.n;
  return n;
}

export function settlementLedger(plot: Homestead): Ledger {
  const kinds = new Map<string, number>();
  for (const p of plot.pieces) kinds.set(p.kind, (kinds.get(p.kind) ?? 0) + 1);
  const counts: Counts = { piece: (k) => kinds.get(k) ?? 0, food: storedFood(plot) };
  const met = (t: TierDef) => t.needs(counts).every((n) => n.have >= n.need);
  let tier = -1;
  // tiers are climbed in order: a village is also a camp
  for (const t of TIERS) if (met(t)) tier = t.tier; else break;
  const nextDef = TIERS.find((t) => t.tier === tier + 1);
  return {
    tier,
    name: tier < 0 ? "Wild ground" : TIERS[tier].name,
    next: nextDef ? { name: nextDef.name, needs: nextDef.needs(counts) } : null,
  };
}

/** The line said when a homestead climbs a tier (null when it did not). */
export function tierRiseLine(before: number, after: number): string | null {
  if (after <= before) return null;
  if (after === 0) return "A bedroll and a fire. This is a camp now.";
  if (after === 1) return "Beds, a well, a fence and food put by. Your camp has become a village.";
  return null;
}

/** SETL-04: a field ripens this long after it is sown (real time, so it grows while you are away). */
export const FIELD_GROW_MS = 20 * 60 * 1000;
/** Wheat cut from one ripe field. */
export const FIELD_YIELD = 4;

type Field = Homestead["pieces"][number];
const growthLeft = (field: Field, now: number) => (field.sown ?? 0) + FIELD_GROW_MS - now;
const minutes = (ms: number) => Math.max(1, Math.ceil(ms / 60000));

/** One line for the settlement panel: null with no field, else how many are ripe, or minutes to the next one. */
export function fieldStatus(plot: Homestead, now: number): { text: string; ripe: boolean } | null {
  const left = plot.pieces.filter((p) => p.kind === "field").map((f) => growthLeft(f, now));
  if (!left.length) return null;
  const ripe = left.filter((ms) => ms <= 0).length;
  if (ripe) return { text: ripe === 1 ? "Wheat ready to cut" : `${ripe} wheat fields ready to cut`, ripe: true };
  return { text: `Wheat ripe in ${minutes(Math.min(...left))} min`, ripe: false };
}

/** Why a field cannot be cut now, or null when it can. */
export function harvestIssue(piece: Field, now: number): string | null {
  if (piece.kind !== "field") return "That is not a field.";
  const left = growthLeft(piece, now);
  return left > 0 ? `The wheat is still growing. Ready in ${minutes(left)} min.` : null;
}
