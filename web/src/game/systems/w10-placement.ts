import { price, validateTerrainSamples, woodDeckFit } from "./homestead.ts";

export type W10Vec = readonly [number, number, number];
export type W10Block = readonly [column: number, row: number, layer: number];
export type W10Volume = { min: W10Vec; max: W10Vec };
export type W10Stock = Readonly<{ id: string; n: number }>;

export type W10Site = {
  volume: W10Volume;
  protectedBounds: readonly W10Volume[];
  occupiedBounds: readonly W10Volume[];
  actor: W10Vec;
  reach: number;
  available: (id: string) => number;
};

export type W10Request =
  | { kind: "fill"; block: W10Block; removed: readonly W10Block[]; cost: W10Stock }
  | { kind: "floor"; heights: readonly number[]; supported: readonly boolean[] };

type Ledger = { debit: readonly W10Stock[]; refund: readonly W10Stock[] };
export type W10Plan = Ledger & (
  | { kind: "refused"; reason: string }
  | { kind: "fill"; removed: readonly W10Block[] }
  | { kind: "floor"; fit: ReturnType<typeof woodDeckFit> }
);

const refuse = (reason: string): W10Plan => ({ kind: "refused", reason, debit: [], refund: [] });
const validVolume = ({ min, max }: W10Volume) =>
  min.every((lo, i) => Number.isFinite(lo) && Number.isFinite(max[i]) && lo < max[i]);
const intersects = (a: W10Volume, b: W10Volume, touching: boolean) => a.min.every((lo, i) => touching
  ? lo <= b.max[i] && b.min[i] <= a.max[i]
  : lo < b.max[i] && b.min[i] < a.max[i]);
const sameBlock = (a: W10Block, b: W10Block) => a.every((v, i) => v === b[i]);

export function planW10Placement(site: W10Site, request: W10Request): W10Plan {
  const { volume, protectedBounds, occupiedBounds, actor, reach, available } = site;
  if (!validVolume(volume) || !actor.every(Number.isFinite) || !Number.isFinite(reach) || reach <= 0
    || !protectedBounds.every(validVolume) || !occupiedBounds.every(validVolume)) return refuse("Placement bounds are invalid.");
  const distance = Math.hypot(...actor.map((v, i) => Math.max(volume.min[i] - v, 0, v - volume.max[i])));
  if (distance > reach) return refuse("That spot is out of reach.");
  if (protectedBounds.some((bound) => intersects(volume, bound, true))) return refuse("This ground is protected.");
  if (occupiedBounds.some((bound) => intersects(volume, bound, false))) return refuse("That spot is occupied.");

  let plan: W10Plan;
  if (request.kind === "fill") {
    const { block, removed, cost } = request;
    if (!block.every(Number.isSafeInteger) || block[2] < 0) return refuse("Invalid excavation block.");
    if (!removed.some((b) => sameBlock(b, block))) return refuse("That block is not excavated.");
    if (removed.some(([x, z, layer]) => x === block[0] && z === block[1] && layer === block[2] + 1))
      return refuse("Fill from the bottom up.");
    if (!cost.id || !Number.isSafeInteger(cost.n) || cost.n <= 0) return refuse("Invalid fill material cost.");
    plan = { kind: "fill", removed: removed.filter((b) => !sameBlock(b, block)), debit: [{ ...cost }], refund: [] };
  } else {
    const issue = validateTerrainSamples("floor", request.heights);
    if (issue) return refuse(issue);
    if (request.supported.length !== request.heights.length || !request.heights.every((_, i) => request.supported[i] === true))
      return refuse("A floor needs solid ground beneath its footprint.");
    plan = { kind: "floor", fit: woodDeckFit(request.heights), debit: price("floor"), refund: [] };
  }
  if (plan.debit.some(({ id, n }) => {
    const count = available(id);
    return !Number.isSafeInteger(count) || count < n;
  })) return refuse("Not enough materials.");
  return plan;
}
