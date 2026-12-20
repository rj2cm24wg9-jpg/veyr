import { PLAY_ITEMS } from "../data/items.ts";
import { ORES, seamDamage, seamDrops, type Ore } from "../data/mining.ts";

type Drop = readonly [item: string, quantity: number];
type Refusal = "duplicate" | "unloaded" | "locked" | "permission" | "materials" | "tool" | "seam" | "output-full";

export type ExtractionSnapshot = Readonly<{
  recorded: boolean;
  loaded: boolean;
  unlocked: boolean;
  permitted: boolean;
  materialsReady: boolean;
  toolTier: number;
  ore: Ore;
  hitsLeft: number;
  fitsOutput: (drops: readonly Drop[]) => boolean;
}>;

export type ExtractionPlan =
  | { ok: false; reason: Refusal }
  | { ok: true; hitsLeft: number; output: readonly Drop[] };

export type PilotCycleSnapshot = Readonly<Omit<ExtractionSnapshot, "materialsReady" | "toolTier"> & {
  bit: string;
  fuel: number;
  service: number;
}>;

export type PilotCyclePlan =
  | { ok: false; reason: Refusal | "partial-seam" }
  | { ok: true; hitsLeft: 0; output: readonly Drop[]; fuelCost: number; serviceCost: 1 };

function blocked(s: Pick<ExtractionSnapshot, "recorded" | "loaded" | "unlocked" | "permitted">): Refusal | undefined {
  if (s.recorded) return "duplicate";
  if (!s.loaded) return "unloaded";
  if (!s.unlocked) return "locked";
  if (!s.permitted) return "permission";
}

export function planExtraction(s: ExtractionSnapshot): ExtractionPlan {
  const reason = blocked(s);
  if (reason) return { ok: false, reason };
  if (!s.materialsReady) return { ok: false, reason: "materials" };
  if (!Number.isSafeInteger(s.toolTier)) return { ok: false, reason: "tool" };
  const damage = seamDamage(s.ore, s.toolTier);
  if (!damage) return { ok: false, reason: "tool" };
  if (!Number.isSafeInteger(s.hitsLeft) || s.hitsLeft <= 0 || s.hitsLeft > ORES[s.ore].hits) return { ok: false, reason: "seam" };

  const hitsLeft = Math.max(0, s.hitsLeft - damage);
  const output = hitsLeft === 0 ? seamDrops(s.ore, s.toolTier) : [];
  if (output.length && !s.fitsOutput(output)) return { ok: false, reason: "output-full" };
  return { ok: true, hitsLeft, output };
}

export function planPilotCycle(s: PilotCycleSnapshot): PilotCyclePlan {
  const reason = blocked(s);
  if (reason) return { ok: false, reason };
  const bit = Object.hasOwn(PLAY_ITEMS, s.bit) ? PLAY_ITEMS[s.bit] : undefined;
  if (!bit?.moveset.includes("pick")) return { ok: false, reason: "tool" };
  const maxHits = ORES[s.ore].hits;
  if (!Number.isSafeInteger(s.hitsLeft) || s.hitsLeft <= 0 || s.hitsLeft > maxHits) return { ok: false, reason: "seam" };
  if (s.hitsLeft !== maxHits) return { ok: false, reason: "partial-seam" };
  const damage = seamDamage(s.ore, bit.tier);
  if (!damage) return { ok: false, reason: "tool" };

  const fuelCost = Math.ceil(maxHits / damage);
  if (!Number.isSafeInteger(s.fuel) || s.fuel < fuelCost ||
      !Number.isSafeInteger(s.service) || s.service < 1) return { ok: false, reason: "materials" };
  const output = seamDrops(s.ore, bit.tier);
  if (!s.fitsOutput(output)) return { ok: false, reason: "output-full" };
  return { ok: true, hitsLeft: 0, output, fuelCost, serviceCost: 1 };
}
