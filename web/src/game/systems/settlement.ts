import { foodOf } from "./hunger.ts";
import type { HumanLook } from "../engine/rig.ts";
import { piecePoint, type Homestead } from "./homestead.ts";

/**
 * SETL-01: the settlement ledger (design bible §17.1, programme Phase 19). A homestead is a camp once it has a
 * bedroll and a fire, and a village once it has four beds, a well, a workbench, a palisade and food in store.
 * Town and city are later tiers. SETL-02 adds the happiness ledger (§17.2) and the first settler, a farmer
 * who arrives from data, and never while the store has no food.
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
  const counts: Counts = { piece: countKinds(plot), food: storedFood(plot) };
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

/**
 * SETL-02: the happiness ledger (design bible §17.2). Five needs, each worth up to 20 points: food, water,
 * beds, safety and work. Happiness falls hard when the food store is empty, whatever else stands.
 */
export type Happiness = { score: number; needs: { label: string; score: number }[] };
/** with no food at all, happiness cannot rise above this */
export const HUNGRY_CAP = 25;

function countKinds(plot: Homestead) {
  const kinds = new Map<string, number>();
  for (const p of plot.pieces) kinds.set(p.kind, (kinds.get(p.kind) ?? 0) + 1);
  return (k: string) => kinds.get(k) ?? 0;
}

export function happiness(plot: Homestead): Happiness {
  const piece = countKinds(plot);
  const food = storedFood(plot);
  const part = (have: number, need: number) => Math.round(20 * Math.min(1, Math.max(0, have) / need));
  const needs = [
    { label: "Food", score: part(food, VILLAGE_FOOD) },
    { label: "Water", score: part(piece("well"), 1) },
    { label: "Beds", score: part(piece("bed"), 4) },
    { label: "Safety", score: part(piece("palisade"), VILLAGE_PALISADE) },
    { label: "Work", score: part(piece("bench"), 1) },
  ];
  const sum = needs.reduce((a, n) => a + n.score, 0);
  return { score: food > 0 ? sum : Math.min(sum, HUNGRY_CAP), needs };
}

/**
 * Settlers come from data. Each one arrives once the homestead reaches its tier, has food in store and is
 * happy enough, and leaves again when any of that stops being true: the presence is read from the plot,
 * so it is saved with the plot and no settler dies off-screen. They live beside Hearthfen, never in it.
 */
export type SettlerDef = { id: string; name: string; role: string; look: HumanLook; tier: number; happiness: number; lines: string[]; arrive: string; leave: string };
export const SETTLERS: readonly SettlerDef[] = [
  {
    id: "settler_farmer", name: "Wenna", role: "Farmer", tier: 1, happiness: 60,
    look: { skin: 0xd6b49a, hair: 0x7a4a2a, hairStyle: "tied", shirt: 0xc4b48e, coat: 0x5e6a3c, trousers: 0x4a3e30, boots: 0x2e241a, apron: 0x7a6844, height: 1.66, frame: 1.0, hat: "straw", belt: 0x2e241a },
    lines: [
      "Wenna. I farm. Word was there's a well out here, a fence, and bread put by. That's all a farmer asks.",
      "Keep the store fed and I'll keep the rows turned.",
      "Hearthfen's a fine town, but it's loud. Out here I can hear the weather coming.",
    ],
    arrive: "Wenna, a farmer, has come to live in your village.",
    leave: "Wenna has packed her things. The village could not keep her.",
  },
];

export function settlersPresent(plot: Homestead): SettlerDef[] {
  if (storedFood(plot) <= 0) return [];
  const tier = settlementLedger(plot).tier;
  const happy = happiness(plot).score;
  return SETTLERS.filter((s) => tier >= s.tier && happy >= s.happiness);
}

/** Arrival and departure lines between two plots, in data order. */
export function settlerLines(before: Homestead, after: Homestead): string[] {
  const was = new Set(settlersPresent(before).map((s) => s.id));
  const now = new Set(settlersPresent(after).map((s) => s.id));
  const out: string[] = [];
  for (const s of SETTLERS) {
    if (now.has(s.id) && !was.has(s.id)) out.push(s.arrive);
    if (was.has(s.id) && !now.has(s.id)) out.push(s.leave);
  }
  return out;
}

export type SettlerStop = { x: number; z: number; wait: number; act: "none" | "gather" | "sweep"; face: number };

/**
 * Where a settler works: beside the well, the workbench and the campfire, in that order, 1.3 m out from each
 * piece towards the middle of the homestead and facing it.
 */
export function settlerStops(plot: Homestead): SettlerStop[] {
  if (!plot.pieces.length) return [];
  let cx = 0, cz = 0;
  for (const p of plot.pieces) { const at = piecePoint(p); cx += at.x; cz += at.z; }
  cx /= plot.pieces.length; cz /= plot.pieces.length;
  const work: [string, SettlerStop["act"], number][] = [["well", "gather", 10], ["bench", "sweep", 8], ["campfire", "none", 6]];
  const stops: SettlerStop[] = [];
  for (const [kind, act, wait] of work) {
    const p = plot.pieces.find((q) => q.kind === kind);
    if (!p) continue;
    const at = piecePoint(p);
    let dx = cx - at.x, dz = cz - at.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.01) { dx = 0; dz = 1; } else { dx /= d; dz /= d; }
    const x = at.x + dx * 1.3, z = at.z + dz * 1.3;
    stops.push({ x, z, wait, act, face: Math.atan2(at.x - x, at.z - z) });
  }
  return stops;
}

/** SETL-03: a field ripens this long after it is sown (real time, so it grows while you are away). */
export const FIELD_GROW_MS = 20 * 60 * 1000;
/** Wheat cut from one ripe field. */
export const FIELD_YIELD = 4;

/**
 * SETL-04: one line for the settlement panel on how the fields stand, so the player knows when to come back:
 * null with no field; untended without a farmer; otherwise how many are ripe, or minutes to the next one.
 */
export function fieldStatus(plot: Homestead, now: number): string | null {
  const fields = plot.pieces.filter((p) => p.kind === "field");
  if (!fields.length) return null;
  if (!settlersPresent(plot).some((s) => s.role === "Farmer")) return "Wheat untended";
  const left = fields.map((f) => (f.sown ?? now) + FIELD_GROW_MS - now);
  const ripe = left.filter((ms) => ms <= 0).length;
  if (ripe) return ripe === 1 ? "Wheat ready to cut" : `${ripe} fields ready to cut`;
  return `Wheat ripe in ${Math.max(1, Math.ceil(Math.min(...left) / 60000))} min`;
}

/** Why a field cannot be harvested now, or null when it can. */
export function harvestIssue(plot: Homestead, piece: Homestead["pieces"][number], now: number): string | null {
  if (piece.kind !== "field") return "That is not a field.";
  if (!settlersPresent(plot).some((s) => s.role === "Farmer")) return "Nobody tends this field. A village with a farmer would.";
  const left = (piece.sown ?? 0) + FIELD_GROW_MS - now;
  if (left > 0) return `The wheat is still growing. Ready in ${Math.max(1, Math.ceil(left / 60000))} min.`;
  return null;
}
