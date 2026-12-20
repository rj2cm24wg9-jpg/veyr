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

export function planExtraction(s: ExtractionSnapshot): ExtractionPlan {
  if (s.recorded) return { ok: false, reason: "duplicate" };
  if (!s.loaded) return { ok: false, reason: "unloaded" };
  if (!s.unlocked) return { ok: false, reason: "locked" };
  if (!s.permitted) return { ok: false, reason: "permission" };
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
